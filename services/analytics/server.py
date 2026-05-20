#!/usr/bin/env python3
"""MCP server for kidpen.space analytics service.

Provides tools for aggregating student mastery data:
- kc_aggregate(class_id, kc_id): Aggregate mastery by KC for a class
- student_summary(student_id): Per-student mastery summary

Uses RLS-respecting Postgres queries with read-only DB role.
"""

from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP

from apps.api.lib.config import get_settings
from apps.api.lib.supabase import get_client

mcp = FastMCP("analytics")


@mcp.tool()
async def kc_aggregate(class_id: str, kc_id: str | None = None) -> dict[str, Any]:
    """Aggregate mastery by KC for a class.

    Args:
        class_id: UUID of the class
        kc_id: Optional UUID of specific KC to filter by

    Returns:
        Dictionary with class_id, kc_data (list of aggregated mastery per KC),
        and summary stats (total_students, avg_mastery, etc.)
    """
    client = await get_client()

    # Get student IDs in this class
    enrollment_result = await (
        client.table("class_enrollments")
        .select("student_id")
        .eq("class_id", class_id)
        .eq("status", "active")
        .execute()
    )
    student_ids = [r["student_id"] for r in enrollment_result.data]

    if not student_ids:
        return {
            "class_id": class_id,
            "kc_data": [],
            "summary": {
                "total_students": 0,
                "total_kcs": 0,
                "avg_mastery": 0.0,
            },
        }

    # Get all KC mastery data for these students
    query = (
        client.table("student_kc_mastery")
        .select(
            "kc_id, p_mastery, attempts, last_attempt_at, "
            "knowledge_components!kc_id(name_th, name_en, ipst_standard_code)"
        )
        .in_("student_id", student_ids)
    )

    if kc_id:
        query = query.eq("kc_id", kc_id)

    mastery_result = await query.execute()

    # Group by KC
    kc_map: dict[str, dict[str, Any]] = {}
    for record in mastery_result.data:
        kc_uuid = record["kc_id"]
        if kc_uuid not in kc_map:
            kc_info = record.get("knowledge_components", {})
            kc_map[kc_uuid] = {
                "kc_id": kc_uuid,
                "kc_name": kc_info.get("name_th") or kc_info.get("name_en", "Unknown") if isinstance(kc_info, dict) else "Unknown",
                "ipst_standard_code": kc_info.get("ipst_standard_code", "") if isinstance(kc_info, dict) else "",
                "student_count": 0,
                "total_mastery": 0.0,
                "avg_mastery": 0.0,
                "min_mastery": 1.0,
                "max_mastery": 0.0,
                "total_attempts": 0,
            }
        km = kc_map[kc_uuid]
        p = float(record.get("p_mastery", 0.0))
        km["student_count"] += 1
        km["total_mastery"] += p
        km["total_attempts"] += record.get("attempts", 0)
        km["min_mastery"] = min(km["min_mastery"], p)
        km["max_mastery"] = max(km["max_mastery"], p)

    # Compute averages
    kc_data = []
    total_mastery_sum = 0.0
    for km in kc_map.values():
        if km["student_count"] > 0:
            km["avg_mastery"] = round(km["total_mastery"] / km["student_count"], 4)
            total_mastery_sum += km["avg_mastery"]
        kc_data.append(km)

    # Sort by KC name
    kc_data.sort(key=lambda x: x["kc_name"])

    total_kcs = len(kc_data)
    avg_mastery = round(total_mastery_sum / total_kcs, 4) if total_kcs > 0 else 0.0

    return {
        "class_id": class_id,
        "kc_data": kc_data,
        "summary": {
            "total_students": len(student_ids),
            "total_kcs": total_kcs,
            "avg_mastery": avg_mastery,
        },
    }


@mcp.tool()
async def student_summary(student_id: str) -> dict[str, Any]:
    """Get per-student mastery summary.

    Args:
        student_id: UUID of the student

    Returns:
        Dictionary with student_id, per-KC mastery details,
        and overall summary stats.
    """
    client = await get_client()

    # Get student profile
    profile_result = await (
        client.table("user_profiles")
        .select("id, display_name, grade_level")
        .eq("id", student_id)
        .limit(1)
        .execute()
    )

    if not profile_result.data:
        return {
            "student_id": student_id,
            "error": "Student not found",
        }

    profile = profile_result.data[0]

    # Get all KC mastery records
    mastery_result = await (
        client.table("student_kc_mastery")
        .select(
            "kc_id, p_mastery, scaffolding_level, attempts, last_attempt_at, "
            "course_id, "
            "knowledge_components!kc_id(name_th, name_en, ipst_standard_code, grade_level), "
            "courses!course_id(name_th, subject)"
        )
        .eq("student_id", student_id)
        .order("last_attempt_at", desc=True)
        .execute()
    )

    # Build KC details
    kc_details = []
    total_mastery = 0.0
    mastered_count = 0

    for record in mastery_result.data:
        kc = record.get("knowledge_components", {})
        course = record.get("courses", {})

        p_mastery = float(record.get("p_mastery", 0.0))
        total_mastery += p_mastery
        if p_mastery >= 0.95:
            mastered_count += 1

        kc_details.append({
            "kc_id": record["kc_id"],
            "kc_name": kc.get("name_th") or kc.get("name_en", "Unknown") if isinstance(kc, dict) else "Unknown",
            "course_id": record.get("course_id"),
            "course_name": course.get("name_th", "") if isinstance(course, dict) else "",
            "subject": course.get("subject", "") if isinstance(course, dict) else "",
            "p_mastery": p_mastery,
            "scaffolding_level": record.get("scaffolding_level", "Challenge"),
            "attempts": record.get("attempts", 0),
            "last_attempt_at": record.get("last_attempt_at"),
            "is_mastered": p_mastery >= 0.95,
            "ipst_standard_code": kc.get("ipst_standard_code", "") if isinstance(kc, dict) else "",
        })

    attempted_kcs = len(kc_details)
    avg_mastery = round(total_mastery / attempted_kcs, 4) if attempted_kcs > 0 else 0.0

    # Group by subject
    subject_breakdown: dict[str, dict[str, Any]] = {}
    for kc in kc_details:
        subject = kc.get("subject", "other")
        if subject not in subject_breakdown:
            subject_breakdown[subject] = {
                "subject": subject,
                "kc_count": 0,
                "total_mastery": 0.0,
                "avg_mastery": 0.0,
                "mastered_count": 0,
            }
        sb = subject_breakdown[subject]
        sb["kc_count"] += 1
        sb["total_mastery"] += kc["p_mastery"]
        if kc["is_mastered"]:
            sb["mastered_count"] += 1

    # Compute subject averages
    for sb in subject_breakdown.values():
        if sb["kc_count"] > 0:
            sb["avg_mastery"] = round(sb["total_mastery"] / sb["kc_count"], 4)
        del sb["total_mastery"]

    return {
        "student_id": student_id,
        "display_name": profile.get("display_name"),
        "grade_level": profile.get("grade_level"),
        "kc_details": kc_details,
        "summary": {
            "total_kcs_attempted": attempted_kcs,
            "mastered_kcs": mastered_count,
            "avg_mastery": avg_mastery,
            "subject_breakdown": list(subject_breakdown.values()),
        },
    }


if __name__ == "__main__":
    mcp.run()