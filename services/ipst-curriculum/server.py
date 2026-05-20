#!/usr/bin/env python3
"""MCP server for IPST Curriculum Service.

Tools:
- ipst.lookup_kc: Look up a knowledge component by IPST standard code
- ipst.next_recommended_kc: Get next recommended KC for a student

Reads from Postgres via service-role.
"""

from __future__ import annotations

import os
from typing import Any

from mcp.server.fastmcp import FastMCP

mcp = FastMCP("ipst-curriculum")

# Mock KC data (in production, this would be from Postgres)
# This mirrors the seed data from 0008_seed_math_kcs_m1_m3.sql
IPST_KC_DATABASE: dict[str, dict[str, Any]] = {
    "M1.1": {
        "kc_id": "11111111-0000-0000-0000-000000000001",
        "name_th": "จำนวนเต็มและการดำเนินการ",
        "name_en": "Integers and Integer Operations",
        "prerequisites": [],
        "grade_level": 7,
    },
    "M1.2": {
        "kc_id": "11111111-0000-0000-0000-000000000002",
        "name_th": "เศษส่วนและทศนิยม",
        "name_en": "Fractions and Decimals",
        "prerequisites": [],
        "grade_level": 7,
    },
    "M1.3": {
        "kc_id": "11111111-0000-0000-0000-000000000003",
        "name_th": "อัตราส่วนและร้อยละ",
        "name_en": "Ratios and Percentages",
        "prerequisites": [],
        "grade_level": 7,
    },
    "M1.4": {
        "kc_id": "11111111-0000-0000-0000-000000000004",
        "name_th": "เลขยกกำลัง",
        "name_en": "Exponents",
        "prerequisites": [],
        "grade_level": 7,
    },
    "M1.5": {
        "kc_id": "11111111-0000-0000-0000-000000000005",
        "name_th": "พหุนามพื้นฐาน",
        "name_en": "Basic Polynomials",
        "prerequisites": [],
        "grade_level": 7,
    },
    "M1.6": {
        "kc_id": "11111111-0000-0000-0000-000000000006",
        "name_th": "สมการเชิงเส้นตัวแปรเดียว",
        "name_en": "Linear Equations in One Variable",
        "prerequisites": [],
        "grade_level": 7,
    },
    "M1.7": {
        "kc_id": "11111111-0000-0000-0000-000000000007",
        "name_th": "พื้นที่ผิวและปริมาตร",
        "name_en": "Surface Area and Volume",
        "prerequisites": [],
        "grade_level": 7,
    },
    "M2.1": {
        "kc_id": "22222222-0000-0000-0000-000000000001",
        "name_th": "ระบบสมการเชิงเส้นสองตัวแปร",
        "name_en": "Systems of Linear Equations",
        "prerequisites": ["11111111-0000-0000-0000-000000000006"],
        "grade_level": 8,
    },
    "M2.2": {
        "kc_id": "22222222-0000-0000-0000-000000000002",
        "name_th": "อสมการเชิงเส้น",
        "name_en": "Linear Inequalities",
        "prerequisites": ["11111111-0000-0000-0000-000000000006"],
        "grade_level": 8,
    },
    "M2.3": {
        "kc_id": "22222222-0000-0000-0000-000000000003",
        "name_th": "การแยกตัวประกอบพหุนาม",
        "name_en": "Polynomial Factorization",
        "prerequisites": ["11111111-0000-0000-0000-000000000005"],
        "grade_level": 8,
    },
    "M2.4": {
        "kc_id": "22222222-0000-0000-0000-000000000004",
        "name_th": "ฟังก์ชันเชิงเส้น",
        "name_en": "Linear Functions",
        "prerequisites": ["11111111-0000-0000-0000-000000000006"],
        "grade_level": 8,
    },
    "M2.5": {
        "kc_id": "22222222-0000-0000-0000-000000000005",
        "name_th": "การวัด",
        "name_en": "Measurement",
        "prerequisites": ["11111111-0000-0000-0000-000000000007"],
        "grade_level": 8,
    },
    "M2.6": {
        "kc_id": "22222222-0000-0000-0000-000000000006",
        "name_th": "ทฤษฎีบทพีทาโกรัส",
        "name_en": "Pythagorean Theorem",
        "prerequisites": ["11111111-0000-0000-0000-000000000001"],
        "grade_level": 8,
    },
    "M3.1": {
        "kc_id": "33333333-0000-0000-0000-000000000001",
        "name_th": "ความน่าจะเป็นพื้นฐาน",
        "name_en": "Basic Probability",
        "prerequisites": ["11111111-0000-0000-0000-000000000002"],
        "grade_level": 9,
    },
    "M3.2": {
        "kc_id": "33333333-0000-0000-0000-000000000002",
        "name_th": "สถิติพื้นฐาน",
        "name_en": "Basic Statistics",
        "prerequisites": [],
        "grade_level": 9,
    },
    "M3.3": {
        "kc_id": "33333333-0000-0000-0000-000000000003",
        "name_th": "การสำรวจข้อมูลและการอธิบายข้อมูล",
        "name_en": "Data Collection and Interpretation",
        "prerequisites": ["33333333-0000-0000-0000-000000000002"],
        "grade_level": 9,
    },
    "M3.4": {
        "kc_id": "33333333-0000-0000-0000-000000000004",
        "name_th": "ฟังก์ชันกำลังสอง",
        "name_en": "Quadratic Functions",
        "prerequisites": ["22222222-0000-0000-0000-000000000004"],
        "grade_level": 9,
    },
    "M3.5": {
        "kc_id": "33333333-0000-0000-0000-000000000005",
        "name_th": "สมการกำลังสอง",
        "name_en": "Quadratic Equations",
        "prerequisites": [
            "22222222-0000-0000-0000-000000000003",
            "33333333-0000-0000-0000-000000000004",
        ],
        "grade_level": 9,
    },
    "M3.6": {
        "kc_id": "33333333-0000-0000-0000-000000000006",
        "name_th": "ตรีโกณมิติเบื้องต้น",
        "name_en": "Introduction to Trigonometry",
        "prerequisites": ["22222222-0000-0000-0000-000000000006"],
        "grade_level": 9,
    },
    "M3.7": {
        "kc_id": "33333333-0000-0000-0000-000000000007",
        "name_th": "วงกลม",
        "name_en": "Circles",
        "prerequisites": ["22222222-0000-0000-0000-000000000005"],
        "grade_level": 9,
    },
}


def _get_kc_by_id(kc_id: str) -> dict[str, Any] | None:
    """Look up a KC by its UUID."""
    for kc_data in IPST_KC_DATABASE.values():
        if kc_data["kc_id"] == kc_id:
            return kc_data
    return None


def _get_next_kc_for_student(
    student_id: str,
    current_kc_id: str,
) -> dict[str, Any] | None:
    """Get next recommended KC based on curriculum graph.

    In a real implementation, this would query student_kc_mastery
    and recommend based on prerequisite mastery.
    """
    # Find current KC in the database
    current_kc = _get_kc_by_id(current_kc_id)

    if current_kc is None:
        return None

    # Get all KCs at the same grade level
    current_grade = current_kc["grade_level"]
    same_grade_kcs = [
        kc for kc in IPST_KC_DATABASE.values()
        if kc["grade_level"] == current_grade and kc["kc_id"] != current_kc_id
    ]

    # Find next sequential KC (by IPST code)
    current_code = None
    for code, kc in IPST_KC_DATABASE.items():
        if kc["kc_id"] == current_kc_id:
            current_code = code
            break

    if current_code is None:
        return None

    # Parse current code (e.g., "M1.6" -> grade=1, num=6)
    parts = current_code.split(".")
    current_grade_num = int(parts[0][1])  # 'M1' -> 1
    current_num = int(parts[1])  # '6' -> 6

    # Try to find next KC in same grade
    next_num = current_num + 1
    next_code = f"M{current_grade_num}.{next_num}"
    if next_code in IPST_KC_DATABASE:
        return {
            "kc_id": IPST_KC_DATABASE[next_code]["kc_id"],
            "rationale_th": f"ต่อจาก {current_code} ในระดับชั้นเดียวกัน",
        }

    # If no more in same grade, try next grade level
    next_grade_num = current_grade_num + 1
    next_code = f"M{next_grade_num}.1"
    if next_code in IPST_KC_DATABASE:
        return {
            "kc_id": IPST_KC_DATABASE[next_code]["kc_id"],
            "rationale_th": f"ไปยังระดับชั้น ม.{next_grade_num}",
        }

    return None


@mcp.tool()
async def lookup_kc(ipst_standard_code: str) -> dict[str, Any]:
    """Look up a knowledge component by IPST standard code.

    Args:
        ipst_standard_code: IPST standard code (e.g., "M1.1", "M2.3")

    Returns:
        Dict with kc_id, name_th, and prerequisites
    """
    if ipst_standard_code not in IPST_KC_DATABASE:
        return {
            "error": f"ไม่พบ KC สำหรับ {ipst_standard_code}",
            "kc_id": None,
            "name_th": None,
            "prerequisites": [],
        }

    kc = IPST_KC_DATABASE[ipst_standard_code]
    return {
        "kc_id": kc["kc_id"],
        "name_th": kc["name_th"],
        "prerequisites": kc["prerequisites"],
    }


@mcp.tool()
async def next_recommended_kc(student_id: str, current_kc_id: str) -> dict[str, Any]:
    """Get next recommended KC for a student.

    Args:
        student_id: Student identifier
        current_kc_id: Current knowledge component ID

    Returns:
        Dict with kc_id and rationale_th
    """
    next_kc = _get_next_kc_for_student(student_id, current_kc_id)

    if next_kc is None:
        return {
            "kc_id": None,
            "rationale_th": "ไม่พบ KC ถัดไปในหลักสูตร",
        }

    return next_kc


@mcp.tool()
async def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "healthy", "service": "ipst-curriculum"}


if __name__ == "__main__":
    mcp.run()