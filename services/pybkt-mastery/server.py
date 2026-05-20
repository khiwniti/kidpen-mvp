#!/usr/bin/env python3
"""MCP server for PyBKT Mastery Service.

Tools:
- bkt.get_mastery: Get current mastery for student on a KC
- bkt.update: Apply Bayesian update for an observation
- bkt.recommend_difficulty: Recommend target difficulty based on mastery

Bayesian Knowledge Tracing implementation with idempotency on (trace_id, student_id, kc_id).
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Any

from mcp.server.fastmcp import FastMCP

mcp = FastMCP("pybkt-mastery")


# Default BKT parameters
DEFAULT_P_L = 0.3  # Initial knowledge probability
DEFAULT_P_T = 0.1  # Learning rate (transit)
DEFAULT_P_G = 0.2  # Guess probability
DEFAULT_P_S = 0.1  # Slip probability


@dataclass
class BKTParams:
    """BKT parameters for a knowledge component."""
    prior: float = DEFAULT_P_L
    learn: float = DEFAULT_P_T
    slip: float = DEFAULT_P_S
    guess: float = DEFAULT_P_G


# In-memory storage for mastery (in production, this would be Postgres)
# Format: {(student_id, kc_id): {"p_mastery": float, "attempts": int, ...}}
_mastery_store: dict[tuple[str, str], dict[str, Any]] = {}


# Idempotency cache: {(trace_id, student_id, kc_id): result}
_idempotency_cache: dict[tuple[str, str, str], dict[str, Any]] = {}


def _get_scaffolding_level(p_mastery: float) -> str:
    """Determine scaffolding level based on mastery probability."""
    if p_mastery >= 0.8:
        return "Challenge"
    elif p_mastery >= 0.5:
        return "Guided"
    elif p_mastery >= 0.2:
        return "Narrowing"
    else:
        return "Atomic"


def _compute_posterior(
    p_l: float,
    p_t: float,
    p_g: float,
    p_s: float,
    correct: bool,
) -> float:
    """Compute posterior probability of knowledge after observation.

    Uses standard BKT equations:
    - P(L|c=1) = P(L) * (1 - P_s) / (P(L) * (1 - P_s) + (1 - P(L)) * P_g)
    - P(L|c=0) = P(L) * P_s / (P(L) * P_s + (1 - P(L)) * (1 - P_g))
    """
    if correct:
        numerator = p_l * (1 - p_s)
        denominator = p_l * (1 - p_s) + (1 - p_l) * p_g
    else:
        numerator = p_l * p_s
        denominator = p_l * p_s + (1 - p_l) * (1 - p_g)

    return numerator / denominator if denominator != 0 else p_l


def _get_idempotency_key(trace_id: str, student_id: str, kc_id: str) -> tuple[str, str, str]:
    """Get the idempotency key tuple."""
    return (trace_id, student_id, kc_id)


@mcp.tool()
async def get_mastery(student_id: str, kc_id: str) -> dict[str, Any]:
    """Get current mastery for a student on a knowledge component.

    Args:
        student_id: Student identifier
        kc_id: Knowledge component identifier

    Returns:
        Dict with p_mastery (0.0-1.0) and scaffolding_level
    """
    key = (student_id, kc_id)
    mastery_data = _mastery_store.get(key, {})

    p_mastery = mastery_data.get("p_mastery", DEFAULT_P_L)
    scaffolding_level = _get_scaffolding_level(p_mastery)

    return {
        "p_mastery": round(p_mastery, 4),
        "scaffolding_level": scaffolding_level,
    }


@mcp.tool()
async def update(
    student_id: str,
    kc_id: str,
    is_correct: bool,
    response_time_ms: int | None = None,
    trace_id: str | None = None,
    bkt_params: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Apply a Bayesian update for a single observation.

    This operation is idempotent on (trace_id, student_id, kc_id).

    Args:
        student_id: Student identifier
        kc_id: Knowledge component identifier
        is_correct: Whether the answer was correct
        response_time_ms: Response time in milliseconds (optional)
        trace_id: Unique trace identifier for idempotency (required for idempotent behavior)
        bkt_params: Override BKT parameters (optional)

    Returns:
        Dict with p_mastery_after, scaffolding_level, and delta
    """
    # Generate trace_id if not provided
    if trace_id is None:
        import uuid
        trace_id = str(uuid.uuid4())

    # Check idempotency cache
    idempotency_key = _get_idempotency_key(trace_id, student_id, kc_id)
    if idempotency_key in _idempotency_cache:
        return _idempotency_cache[idempotency_key]

    # Get or initialize mastery
    key = (student_id, kc_id)
    mastery_data = _mastery_store.get(key, {"p_mastery": DEFAULT_P_L, "attempts": 0})

    p_l = mastery_data.get("p_mastery", DEFAULT_P_L)

    # Get BKT params with defaults
    params = bkt_params or {}
    p_t = params.get("learn", DEFAULT_P_T)
    p_g = params.get("guess", DEFAULT_P_G)
    p_s = params.get("slip", DEFAULT_P_S)

    # Apply learning (transit): P(L') = P(L) + (1 - P(L)) * P_t
    p_l_with_learning = p_l + (1 - p_l) * p_t

    # Compute posterior after observation
    posterior = _compute_posterior(
        p_l_with_learning,
        p_t,
        p_g,
        p_s,
        is_correct,
    )

    delta = posterior - p_l

    # Update storage
    mastery_data["p_mastery"] = posterior
    mastery_data["attempts"] = mastery_data.get("attempts", 0) + 1
    _mastery_store[key] = mastery_data

    scaffolding_level = _get_scaffolding_level(posterior)

    result = {
        "p_mastery_after": round(posterior, 4),
        "scaffolding_level": scaffolding_level,
        "delta": round(delta, 4),
    }

    # Cache for idempotency
    _idempotency_cache[idempotency_key] = result

    return result


@mcp.tool()
async def recommend_difficulty(
    student_id: str,
    kc_id: str,
    target_mastery: float | None = None,
) -> dict[str, Any]:
    """Recommend target difficulty based on current mastery.

    Args:
        student_id: Student identifier
        kc_id: Knowledge component identifier
        target_mastery: Optional target mastery level (default 0.65)

    Returns:
        Dict with target_difficulty and scaffolding_level
    """
    # Get current mastery
    mastery_result = await get_mastery(student_id, kc_id)
    p_mastery = mastery_result["p_mastery"]

    # Target mastery for optimal learning zone
    if target_mastery is None:
        target_mastery = 0.65

    # Calculate target difficulty
    # Higher mastery -> harder problems, lower mastery -> easier
    # Using a simple linear mapping with bounds
    current_level = _get_scaffolding_level(p_mastery)

    # Target difficulty is slightly above current mastery for challenge
    target_difficulty = min(0.95, max(0.1, p_mastery + 0.15))

    return {
        "target_difficulty": round(target_difficulty, 2),
        "scaffolding_level": current_level,
    }


@mcp.tool()
async def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "healthy", "service": "pybkt-mastery"}


if __name__ == "__main__":
    mcp.run()