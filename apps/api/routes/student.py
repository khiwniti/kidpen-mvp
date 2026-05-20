"""Student mastery routes for kidpen.space API.

GET /v1/student/mastery - Get student's mastery across all KCs
"""

from __future__ import annotations

from typing import Annotated, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from supabase import AsyncClient

from apps.api.middleware.auth import AuthUser, get_current_user, get_supabase_client


router = APIRouter(prefix="/v1/student", tags=["student"])


class MasteryKCItem(BaseModel):
    """Single KC mastery item."""

    kc_id: str = Field(description="Knowledge Component ID")
    kc_name_th: str = Field(description="KC name in Thai")
    ipst_standard_code: str = Field(description="IPST standard code")
    course_id: str = Field(description="Parent course ID")
    course_name_th: str = Field(description="Course name in Thai")
    p_mastery: float = Field(ge=0, le=1, description="Mastery probability")
    scaffolding_level: str = Field(description="Current scaffolding level")
    attempts: int = Field(ge=0, description="Number of attempts")
    last_attempt_at: Optional[str] = Field(
        default=None,
        description="ISO timestamp of last attempt",
    )
    is_mastered: bool = Field(
        description="True if p_mastery >= 0.95",
    )


class MasterySummary(BaseModel):
    """Aggregated mastery summary."""

    total_kcs: int = Field(description="Total KCs in user's grade level")
    attempted_kcs: int = Field(description="Number of KCs attempted")
    mastered_kcs: int = Field(description="Number of KCs mastered (p >= 0.95)")
    avg_mastery: float = Field(
        ge=0,
        le=1,
        description="Average mastery across attempted KCs",
    )
    subject_breakdown: dict[str, dict[str, float]] = Field(
        default_factory=dict,
        description="Per-subject mastery stats",
    )


class StudentMasteryResponse(BaseModel):
    """Complete mastery state for a student."""

    student_id: str = Field(description="Student's user ID")
    grade_level: int = Field(description="Student's grade level")
    summary: MasterySummary = Field(description="Aggregated mastery summary")
    kc_details: list[MasteryKCItem] = Field(
        default_factory=list,
        description="Mastery details per KC",
    )


@router.get(
    "/mastery",
    response_model=StudentMasteryResponse,
    summary="Get student mastery",
    description="Returns mastery state for all KCs the student has attempted.",
    responses={
        200: {"description": "Mastery data returned"},
        401: {"description": "Not authenticated"},
        403: {"description": "Not a student"},
    },
)
async def get_student_mastery(
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
    subject: Optional[str] = Query(
        None,
        description="Filter by subject (math, physics, etc.)",
    ),
    course_id: Optional[str] = Query(
        None,
        description="Filter by specific course",
    ),
    limit: int = Query(
        50,
        ge=1,
        le=200,
        description="Max KCs to return (ordered by last activity)",
    ),
):
    """Get mastery state for the authenticated student.

    Returns aggregated summary plus per-KC details for all KCs
    the student has attempted (has at least one mastery record).
    """
    # Verify student role
    if current_user.role != "student":
        return StudentMasteryResponse(
            student_id=current_user.id,
            grade_level=current_user.grade_level or 7,
            summary=MasterySummary(
                total_kcs=0,
                attempted_kcs=0,
                mastered_kcs=0,
                avg_mastery=0.0,
            ),
            kc_details=[],
        )

    student_id = current_user.id
    grade_level = current_user.grade_level or 7

    # Get all mastery records for this student
    mastery_query = (
        client.table("student_kc_mastery")
        .select("*, knowledge_components!inner(*, courses!inner(*))")
        .eq("student_id", student_id)
    )

    if subject:
        mastery_query = mastery_query.eq("knowledge_components.courses.subject", subject)
    if course_id:
        mastery_query = mastery_query.eq("course_id", course_id)

    mastery_result = await mastery_query.order("last_attempt_at", desc=True).limit(limit).execute()

    # Build KC details list
    kc_details: list[MasteryKCItem] = []
    total_mastery = 0.0

    for m in mastery_result.data:
        kc = m.get("knowledge_components", {})
        course = kc.get("courses", {}) if isinstance(kc.get("courses"), dict) else {}

        p_mastery = float(m.get("p_mastery", 0.0))
        total_mastery += p_mastery

        kc_details.append(
            MasteryKCItem(
                kc_id=m["kc_id"],
                kc_name_th=kc.get("name_th", "Unknown"),
                ipst_standard_code=kc.get("ipst_standard_code", ""),
                course_id=m["course_id"],
                course_name_th=course.get("name_th", "Unknown"),
                p_mastery=p_mastery,
                scaffolding_level=m.get("scaffolding_level", "Challenge"),
                attempts=m.get("attempts", 0),
                last_attempt_at=m.get("last_attempt_at"),
                is_mastered=p_mastery >= 0.95,
            )
        )

    attempted_kcs = len(kc_details)
    mastered_kcs = sum(1 for kc in kc_details if kc.is_mastered)
    avg_mastery = total_mastery / attempted_kcs if attempted_kcs > 0 else 0.0

    # Get total KC count for grade level
    total_kcs_result = await (
        client.table("knowledge_components")
        .select("id", count="exact")
        .eq("grade_level", grade_level)
        .execute()
    )
    total_kcs = total_kcs_result.count or 0

    # Build subject breakdown
    subject_breakdown: dict[str, dict[str, float]] = {}
    for kc in kc_details:
        course_subject = _normalize_subject(kc.course_name_th)
        if course_subject not in subject_breakdown:
            subject_breakdown[course_subject] = {
                "attempted": 0,
                "mastered": 0,
                "avg_mastery": 0.0,
                "total_mastery": 0.0,
            }

        sb = subject_breakdown[course_subject]
        sb["attempted"] += 1
        sb["total_mastery"] += kc.p_mastery
        if kc.is_mastered:
            sb["mastered"] += 1

    # Compute averages
    for sb in subject_breakdown.values():
        sb["avg_mastery"] = round(sb["total_mastery"] / sb["attempted"], 3) if sb["attempted"] > 0 else 0.0
        del sb["total_mastery"]

    summary = MasterySummary(
        total_kcs=total_kcs,
        attempted_kcs=attempted_kcs,
        mastered_kcs=mastered_kcs,
        avg_mastery=round(avg_mastery, 3),
        subject_breakdown=subject_breakdown,
    )

    return StudentMasteryResponse(
        student_id=student_id,
        grade_level=grade_level,
        summary=summary,
        kc_details=kc_details,
    )


def _normalize_subject(course_name_th: str) -> str:
    """Normalize subject name from course name for grouping."""
    name_lower = course_name_th.lower()
    if "คณิต" in course_name_th or "math" in name_lower:
        return "math"
    if "ฟิสิก" in course_name_th or "physics" in name_lower:
        return "physics"
    if "เคมี" in course_name_th or "chemistry" in name_lower:
        return "chemistry"
    if "ชีว" in course_name_th or "biology" in name_lower:
        return "biology"
    return "other"