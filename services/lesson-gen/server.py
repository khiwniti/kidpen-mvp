#!/usr/bin/env python3
"""MCP server for Lesson Generator Service.

Tools:
- lesson.generate_practice: Generate a practice problem from a quiz_item template

Uses Jinja2 for templating and SymPy for parameterization.
"""

from __future__ import annotations

import random
from typing import Any

from mcp.server.fastmcp import FastMCP

mcp = FastMCP("lesson-gen")

# Widget types referenced in the seed data
WIDGET_REGISTRY: dict[str, dict[str, Any]] = {
    "integer_number_line": {
        "type": "number_line",
        "description": "Integer number line visualization",
        "props": {"min": -10, "max": 10},
    },
    "fraction_tiles": {
        "type": "fraction_tiles",
        "description": "Fraction tiles visualization",
        "props": {"max_denominator": 12},
    },
    "percent_bar": {
        "type": "percent_bar",
        "description": "Percentage bar visualization",
        "props": {"max_value": 100},
    },
    "exponent_tiles": {
        "type": "exponent_tiles",
        "description": "Exponent tiles for visualizing powers",
        "props": {"max_exponent": 10},
    },
    "algebra_tiles": {
        "type": "algebra_tiles",
        "description": "Algebra tiles for polynomial manipulation",
        "props": {"max_degree": 3},
    },
    "balance_scale": {
        "type": "balance_scale",
        "description": "Balance scale for solving equations",
        "props": {},
    },
    "3d_shapes": {
        "type": "3d_shapes",
        "description": "3D shapes for volume calculations",
        "props": {"shapes": ["prism", "cylinder", "pyramid", "cone"]},
    },
    "system_solver": {
        "type": "system_solver",
        "description": "System of linear equations solver",
        "props": {"variables": ["x", "y"]},
    },
    "inequality_number_line": {
        "type": "inequality_number_line",
        "description": "Number line for inequalities",
        "props": {"min": -20, "max": 20},
    },
    "factorization_tiles": {
        "type": "factorization_tiles",
        "description": "Algebra tiles for factorization",
        "props": {},
    },
    "function_graph": {
        "type": "function_graph",
        "description": "Function graph plotter",
        "props": {},
    },
    "slope_explorer": {
        "type": "slope_explorer",
        "description": "Interactive slope explorer",
        "props": {},
    },
    "unit_converter": {
        "type": "unit_converter",
        "description": "Unit conversion tool",
        "props": {"categories": ["length", "area", "volume"]},
    },
    "pythagorean_tiles": {
        "type": "pythagorean_tiles",
        "description": "Pythagorean theorem visualization",
        "props": {},
    },
    "probability_spinner": {
        "type": "probability_spinner",
        "description": "Probability spinner",
        "props": {"max_sections": 12},
    },
    "statistic_calculator": {
        "type": "statistic_calculator",
        "description": "Statistics calculator",
        "props": {},
    },
    "data_collection_form": {
        "type": "data_collection_form",
        "description": "Data collection form",
        "props": {},
    },
    "parabola_explorer": {
        "type": "parabola_explorer",
        "description": "Parabola explorer",
        "props": {},
    },
    "quadratic_solver": {
        "type": "quadratic_solver",
        "description": "Quadratic equation solver",
        "props": {},
    },
    "trig_explorer": {
        "type": "trig_explorer",
        "description": "Trigonometry explorer",
        "props": {},
    },
    "circle_explorer": {
        "type": "circle_explorer",
        "description": "Circle properties explorer",
        "props": {},
    },
}


def _generate_params(param_ranges: dict[str, list[int]], seed: int | None = None) -> dict[str, int]:
    """Generate parameter values from ranges.

    Args:
        param_ranges: Dict mapping param names to [min, max] ranges
        seed: Optional random seed for reproducibility

    Returns:
        Dict of generated parameter values
    """
    if seed is not None:
        random.seed(seed)

    params = {}
    for name, range_spec in param_ranges.items():
        if isinstance(range_spec, list) and len(range_spec) == 2:
            min_val, max_val = range_spec
            params[name] = random.randint(min_val, max_val)
    return params


def _compute_answer(template: dict[str, Any], params: dict[str, int]) -> str:
    """Compute the answer from a quiz_item template.

    Args:
        template: Quiz item template with answer_validator
        params: Generated parameter values

    Returns:
        Computed answer as string
    """
    validator = template.get("answer_validator", {})
    validator_type = validator.get("type", "")

    if validator_type == "sympy_numeric":
        import sympy
        expression = validator.get("expression", "")
        param_names = validator.get("param_names", [])
        actual_params = {name: params.get(name, 0) for name in param_names}
        result = sympy.N(sympy.sympify(expression).subs(actual_params))
        return str(result)

    elif validator_type == "sympy_expression":
        expression = validator.get("expression", "")
        param_names = validator.get("param_names", [])
        actual_params = {name: params.get(name, 0) for name in param_names}
        import sympy
        result = sympy.sympify(expression).subs(actual_params)
        return str(result)

    elif validator_type == "fraction":
        numerator = validator.get("numerator", 0)
        denominator = validator.get("denominator", 1)
        return f"{numerator}/{denominator}"

    else:
        return "..."  # Placeholder for unsupported types


def _get_widget_for_kc(kc_id: str) -> dict[str, Any] | None:
    """Get the primary widget for a KC.

    In a real implementation, this would query the database.
    For now, return a default widget based on KC grade.
    """
    grade = int(kc_id.split("-")[0][-1])  # Extract grade from first 3 digits

    default_widgets = {
        1: "integer_number_line",
        2: "algebra_tiles",
        3: "quadratic_solver",
    }

    widget_name = default_widgets.get(grade, "integer_number_line")
    return WIDGET_REGISTRY.get(widget_name)


@mcp.tool()
async def generate_practice(
    kc_id: str,
    seed: int | None = None,
    target_difficulty: float = 0.5,
) -> dict[str, Any]:
    """Generate a practice problem from a KC.

    Args:
        kc_id: Knowledge component identifier
        seed: Optional random seed for reproducibility
        target_difficulty: Target difficulty (0.0-1.0)

    Returns:
        Dict with rendered_md, answer_validator, and optional widget
    """
    # Mock quiz item data (mirrors seed data from 0008_seed_math_kcs_m1_m3.sql)
    QUIZ_ITEMS: dict[str, dict[str, Any]] = {
        "11111111-0000-0000-0000-000000000001": {
            "question_template": "a + b = ? เมื่อ a={a}, b={b}",
            "param_ranges": {"a": [-5, 5], "b": [-5, 5]},
            "answer_validator": {"type": "sympy_numeric", "expression": "a + b", "param_names": ["a", "b"]},
            "widget_refs": ["integer_number_line"],
        },
        "11111111-0000-0000-0000-000000000002": {
            "question_template": "{a}/{b} + {c}/{d} = ?",
            "param_ranges": {"a": [1, 9], "b": [2, 5], "c": [1, 9], "d": [2, 5]},
            "answer_validator": {"type": "sympy_numeric", "expression": "a/b + c/d", "param_names": ["a", "b", "c", "d"]},
            "widget_refs": ["fraction_tiles"],
        },
        "11111111-0000-0000-0000-000000000003": {
            "question_template": "ร้อยละ {p} ของ {n} มีค่าเท่าไร",
            "param_ranges": {"p": [10, 50], "n": [100, 500]},
            "answer_validator": {"type": "sympy_numeric", "expression": "p*n/100", "param_names": ["p", "n"]},
            "widget_refs": ["percent_bar"],
        },
        "11111111-0000-0000-0000-000000000004": {
            "question_template": "2^{n} = ? เมื่อ n={n}",
            "param_ranges": {"n": [3, 10]},
            "answer_validator": {"type": "sympy_numeric", "expression": "2**n", "param_names": ["n"]},
            "widget_refs": ["exponent_tiles"],
        },
        "11111111-0000-0000-0000-000000000005": {
            "question_template": "({a}x + {b}) + ({c}x + {d}) = ?",
            "param_ranges": {"a": [1, 5], "b": [1, 5], "c": [1, 5], "d": [1, 5]},
            "answer_validator": {"type": "sympy_expression", "expression": "(a*x + b) + (c*x + d)", "param_names": ["a", "b", "c", "d"]},
            "widget_refs": ["algebra_tiles"],
        },
        "11111111-0000-0000-0000-000000000006": {
            "question_template": "แก้สมการ {a}x + {b} = {c} หาค่า x",
            "param_ranges": {"a": [1, 5], "b": [1, 10], "c": [5, 20]},
            "answer_validator": {"type": "sympy_numeric", "expression": "(c-b)/a", "param_names": ["a", "b", "c"]},
            "widget_refs": ["balance_scale"],
        },
        "11111111-0000-0000-0000-000000000007": {
            "question_template": "ปริมาตรทรงกระบอก r={r}, h={h} หาปริมาตร",
            "param_ranges": {"r": [1, 5], "h": [3, 10]},
            "answer_validator": {"type": "sympy_numeric", "expression": "pi*r**2*h", "param_names": ["r", "h"]},
            "widget_refs": ["3d_shapes"],
        },
        "22222222-0000-0000-0000-000000000001": {
            "question_template": "แก้ระบบสมการ: {a}x + {b}y = {c}, {d}x + {e}y = {f}",
            "param_ranges": {"a": [1, 3], "b": [1, 3], "c": [5, 15], "d": [1, 3], "e": [1, 3], "f": [5, 15]},
            "answer_validator": {"type": "sympy_system", "expressions": ["a*x + b*y - c", "d*x + e*y - f"], "variables": ["x", "y"], "param_names": ["a", "b", "c", "d", "e", "f"]},
            "widget_refs": ["system_solver"],
        },
    }

    # Get quiz item for KC (or use default)
    quiz_item = QUIZ_ITEMS.get(kc_id, {
        "question_template": "แก้โจทย์: {a}x + {b} = {c}",
        "param_ranges": {"a": [1, 5], "b": [1, 10], "c": [5, 20]},
        "answer_validator": {"type": "sympy_numeric", "expression": "(c-b)/a", "param_names": ["a", "b", "c"]},
        "widget_refs": ["balance_scale"],
    })

    # Generate parameters
    params = _generate_params(quiz_item["param_ranges"], seed)

    # Render question
    question_template = quiz_item["question_template"]
    try:
        rendered_md = question_template.format(**params)
    except KeyError:
        rendered_md = question_template

    # Compute answer
    answer_validator = quiz_item["answer_validator"]
    computed_answer = _compute_answer(quiz_item, params)

    # Get widget
    widget = None
    widget_refs = quiz_item.get("widget_refs", [])
    if widget_refs:
        widget_name = widget_refs[0]
        if widget_name in WIDGET_REGISTRY:
            widget = WIDGET_REGISTRY[widget_name]

    return {
        "rendered_md": rendered_md,
        "answer_validator": {
            **answer_validator,
            "expected_answer": computed_answer,
        },
        "widget": widget,
        "params": params,
    }


@mcp.tool()
async def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "healthy", "service": "lesson-gen"}


if __name__ == "__main__":
    mcp.run()