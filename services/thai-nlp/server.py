#!/usr/bin/env python3
"""MCP server for Thai NLP Service.

Tools:
- thai.tokenize: Tokenize Thai text into words
- thai.normalize: Normalize Thai text

Uses PyThaiNLP for Thai language processing.
"""

from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP

mcp = FastMCP("thai-nlp")


def _tokenize_with_pythainlp(text: str) -> list[str]:
    """Tokenize using PyThaiNLP."""
    try:
        from pythainlp import word_tokenize
        tokens = word_tokenize(text, engine="newmm")
        return [t for t in tokens if t.strip()]
    except ImportError:
        # Fallback: simple character-based tokenization
        return list(text)


def _normalize_with_pythainlp(text: str) -> str:
    """Normalize using PyThaiNLP."""
    try:
        from pythainlp.normalize import normalize
        return normalize(text)
    except ImportError:
        # Fallback: return original text
        return text


@mcp.tool()
async def tokenize(text: str) -> dict[str, Any]:
    """Tokenize Thai text into words.

    Args:
        text: Thai text to tokenize

    Returns:
        Dict with tokens list
    """
    if not text:
        return {"tokens": []}

    tokens = _tokenize_with_pythainlp(text)
    return {"tokens": tokens}


@mcp.tool()
async def normalize(text: str) -> dict[str, Any]:
    """Normalize Thai text.

    Normalization includes:
    - Removing duplicate spaces
    - Normalizing Thai characters (e.g., ำ -> ำ)
    - Tone mark normalization

    Args:
        text: Thai text to normalize

    Returns:
        Dict with normalized text
    """
    if not text:
        return {"normalized": ""}

    normalized = _normalize_with_pythainlp(text)
    # Also remove duplicate whitespace
    import re
    normalized = re.sub(r'\s+', ' ', normalized).strip()

    return {"normalized": normalized}


@mcp.tool()
async def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "healthy", "service": "thai-nlp"}


if __name__ == "__main__":
    mcp.run()