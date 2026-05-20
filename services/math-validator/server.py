#!/usr/bin/env python3
"""MCP server for Math Validation Service.

Tools:
- math.validate_answer: Validate student answer against expected answer
- math.generate_steps: Generate scaffolding steps for a problem

Uses SymPy for mathematical expression validation.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

from mcp.server.fastmcp import FastMCP

mcp = FastMCP("math-validator")


@dataclass
class ValidationResult:
    """Result of math answer validation."""
    is_correct: bool
    equivalence_method: Literal["sympy.simplify", "exact", "set_equal", "mc_match"]
    feedback_hint_th: str | None = None


@dataclass
class Step:
    """A scaffolding step for problem solving."""
    prompt_th: str
    answer: str


@dataclass
class StepsResult:
    """Result of steps generation."""
    steps: list[Step]


def _simplify_expr(expr: str) -> str:
    """Simplify an expression using SymPy."""
    import sympy
    from sympy import simplify, sympify, Symbol
    expr = sympify(expr)
    simplified = simplify(expr)
    return str(simplified)


def _normalize_expr(expr: str) -> str:
    """Normalize expression by replacing ^ with ** for exponentiation."""
    return expr.replace("^", "**")


def _expressions_equal(expr1: str, expr2: str) -> bool:
    """Check if two expressions are mathematically equal."""
    try:
        import sympy
        from sympy import simplify, sympify
        e1 = sympify(_normalize_expr(expr1.strip()))
        e2 = sympify(_normalize_expr(expr2.strip()))
        return simplify(e1 - e2) == 0
    except Exception:
        return False


def _numeric_equal(submitted: str, expected: str, tolerance: float = 1e-9) -> bool:
    """Check if two numeric values are equal within tolerance."""
    try:
        import sympy
        submitted_val = float(sympy.N(sympify(_normalize_expr(submitted.strip()))))
        expected_val = float(sympy.N(sympify(_normalize_expr(expected.strip()))))
        return abs(submitted_val - expected_val) <= tolerance
    except Exception:
        return False


def _sets_equal(submitted: str, expected: str) -> bool:
    """Check if two sets are equal."""
    try:
        def parse_set(s: str) -> set:
            s = s.strip()
            if not (s.startswith("{") and s.endswith("}")):
                raise ValueError("Set must be enclosed in braces")
            inner = s[1:-1].strip()
            if not inner:
                return set()
            items = [item.strip() for item in inner.split(",")]
            return set(items)
        return parse_set(submitted) == parse_set(expected)
    except Exception:
        return False


@mcp.tool()
async def validate_answer(
    kc_id: str,
    quiz_item_id: str,
    expected: dict[str, Any],
    submitted: str,
) -> dict[str, Any]:
    """Validate a student's answer against the expected answer.

    Args:
        kc_id: Knowledge component identifier
        quiz_item_id: Quiz item identifier
        expected: Expected answer dict with 'kind' (numeric|expression|set|mc) and 'value'
        submitted: Student's submitted answer

    Returns:
        Validation result with is_correct, equivalence_method, and feedback_hint_th
    """
    kind = expected.get("kind", "numeric")
    value = expected.get("value", "")

    submitted = submitted.strip()

    if kind == "numeric":
        if _numeric_equal(submitted, value):
            return {
                "is_correct": True,
                "equivalence_method": "exact",
                "feedback_hint_th": None,
            }
        else:
            return {
                "is_correct": False,
                "equivalence_method": "exact",
                "feedback_hint_th": "ลองตรวจสอบการคำนวณอีกครั้ง",
            }

    elif kind == "expression":
        if _expressions_equal(submitted, value):
            return {
                "is_correct": True,
                "equivalence_method": "sympy.simplify",
                "feedback_hint_th": None,
            }
        else:
            return {
                "is_correct": False,
                "equivalence_method": "sympy.simplify",
                "feedback_hint_th": "นิพจน์ไม่ถูกต้อง ลองทำให้ง่ายขึ้นอีกครั้ง",
            }

    elif kind == "set":
        if _sets_equal(submitted, value):
            return {
                "is_correct": True,
                "equivalence_method": "set_equal",
                "feedback_hint_th": None,
            }
        else:
            return {
                "is_correct": False,
                "equivalence_method": "set_equal",
                "feedback_hint_th": "เซตไม่ถูกต้อง ตรวจสอบสมาชิกในเซต",
            }

    elif kind == "mc":
        if submitted.upper() == value.upper():
            return {
                "is_correct": True,
                "equivalence_method": "mc_match",
                "feedback_hint_th": None,
            }
        else:
            return {
                "is_correct": False,
                "equivalence_method": "mc_match",
                "feedback_hint_th": "ตัวเลือกไม่ถูกต้อง",
            }

    else:
        return {
            "is_correct": False,
            "equivalence_method": "exact",
            "feedback_hint_th": f"ประเภทการตรวจสอบ '{kind}' ไม่รองรับ",
        }


@mcp.tool()
async def generate_steps(
    kc_id: str,
    problem_template: dict[str, Any],
    level: Literal["Atomic", "Narrowing", "Guided", "Challenge"] = "Guided",
) -> dict[str, Any]:
    """Generate scaffolding steps for a problem.

    Args:
        kc_id: Knowledge component identifier
        problem_template: Problem template dict with question_template and param_ranges
        level: Scaffolding level (Atomic, Narrowing, Guided, Challenge)

    Returns:
        List of steps with prompt_th and answer
    """
    question = problem_template.get("question_template", "")
    param_ranges = problem_template.get("param_ranges", {})

    steps: list[dict[str, str]] = []

    if level == "Atomic":
        # Break down to smallest steps
        steps = [
            {"prompt_th": "อ่านโจทย์ให้เข้าใจ: " + question, "answer": ""},
            {"prompt_th": "ระบุตัวเลขที่กำหนดในโจทย์", "answer": ""},
            {"prompt_th": "เลือกวิธีการคำนวณ", "answer": ""},
            {"prompt_th": "คำนวณคำตอบ", "answer": ""},
            {"prompt_th": "ตรวจสอบคำตอบ", "answer": ""},
        ]

    elif level == "Narrowing":
        # Focus on key concepts
        steps = [
            {"prompt_th": "โจทย์ถามอะไร?", "answer": ""},
            {"prompt_th": "ใช้สูตรอะไรในการคำนวณ?", "answer": ""},
            {"prompt_th": "แทนค่าและคำนวณ", "answer": ""},
        ]

    elif level == "Guided":
        # Moderate guidance
        steps = [
            {"prompt_th": "ทำตามขั้นตอน: " + question, "answer": ""},
            {"prompt_th": "คำนวณผลลัพธ์", "answer": ""},
        ]

    else:  # Challenge
        # Minimal guidance
        steps = [
            {"prompt_th": "แก้ปัญหา: " + question, "answer": ""},
        ]

    return {"steps": steps}


@mcp.tool()
async def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "healthy", "service": "math-validator"}


if __name__ == "__main__":
    mcp.run()