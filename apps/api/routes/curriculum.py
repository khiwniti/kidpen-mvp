"""Curriculum routes for kidpen.space API.

GET /v1/curriculum/courses - List all courses with mastery indicators
GET /v1/curriculum/kcs/{kcId} - Get KC detail with lessons and quiz items
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from supabase import AsyncClient

from apps.api.middleware.auth import AuthUser, get_current_user, get_supabase_client


router = APIRouter(prefix="/v1/curriculum", tags=["curriculum"])


# Request/Response Models

class CourseResponse(BaseModel):
    """Course with mastery indicators for a student."""

    id: str = Field(description="Course UUID")
    subject: str = Field(description="Subject: math, physics, etc.")
    grade_level: int = Field(description="Grade level (7-12)")
    name_th: str = Field(description="Course name in Thai")
    name_en: str = Field(description="Course name in English")
    is_active: bool = Field(description="Whether the course is active")
    mastery_summary: dict | None = Field(
        default=None,
        description="Aggregated mastery stats: total_kcs, attempted, avg_mastery",
    )


class KCLesson(BaseModel):
    """Lesson template associated with a KC."""

    id: str
    body_md: str | None = None
    widget_refs: list[dict] = Field(default_factory=list)
    version: int = 1


class QuizItem(BaseModel):
    """Quiz item template for a KC."""

    id: str
    template: dict
    answer_kind: str  # numeric, expression, multiple_choice, set_construction
    difficulty: float | None = None


class KCPrerequisite(BaseModel):
    """Prerequisite KC reference."""

    id: str
    ipst_standard_code: str
    name_th: str
    is_mastered: bool = False


class KCResponse(BaseModel):
    """Knowledge Component detail response."""

    id: str = Field(description="KC UUID")
    course_id: str = Field(description="Parent course UUID")
    ipst_standard_code: str = Field(description="IPST standard code, e.g. M3.A.1.2")
    name_th: str = Field(description="KC name in Thai")
    name_en: str | None = Field(description="KC name in English")
    description_th: str | None = Field(description="Description in Thai")
    description_en: str | None = Field(description="Description in English")
    grade_level: int = Field(description="Grade level (7-12)")
    prerequisite_kc_ids: list[str] = Field(default_factory=list)
    prerequisites: list[KCPrerequisite] = Field(default_factory=list)
    bkt_params: dict | None = Field(
        default=None,
        description="Bayesian Knowledge Tracing parameters",
    )
    difficulty: float | None = Field(description="Difficulty calibration (0-1)")
    is_unlocked: bool = Field(description="Whether the student can access this KC")
    unlock_reason: str | None = Field(
        default=None,
        description="Thai explanation of why KC is locked",
    )
    mastery: dict | None = Field(
        default=None,
        description="Student's mastery state: p_mastery, scaffolding_level, attempts",
    )
    lessons: list[KCLesson] = Field(default_factory=list)
    quiz_items: list[QuizItem] = Field(default_factory=list)

    model_config = {
        "from_attributes": True,
    }


class MasteryStatus(BaseModel):
    """Mastery status for a KC."""

    kc_id: str
    p_mastery: float = Field(ge=0, le=1)
    scaffolding_level: str = "Challenge"
    attempts: int = 0


# Dependency to get optional user for curriculum listing
OptionalUserDep = Annotated[AuthUser | None, Depends(get_current_user)]


async def _check_kc_prerequisites(
    client: AsyncClient,
    student_id: str,
    kc_id: str,
    prerequisite_ids: list[str],
    grade_level: int,
) -> tuple[bool, str | None]:
    """Check if all prerequisites are met for a KC.

    Returns:
        (is_unlocked, unlock_reason)
    """
    if not prerequisite_ids:
        return True, None

    # Get student's mastery for all prerequisites
    mastery_result = await client.table("student_kc_mastery").select("*").eq(
        "student_id", student_id
    ).in_("kc_id", prerequisite_ids).execute()

    mastered_ids = {m["kc_id"] for m in mastery_result.data if m["p_mastery"] >= 0.7}

    missing_prereqs = [pid for pid in prerequisite_ids if pid not in mastered_ids]

    if missing_prereqs:
        # Get names of missing prerequisites
        prereq_result = await client.table("knowledge_components").select(
            "id, name_th"
        ).in_("id", missing_prereqs).execute()

        missing_names = [p["name_th"] for p in prereq_result.data]
        reason = f"ต้องเรียนบท «{', '.join(missing_names)}» ให้จบก่อนนะ"
        return False, reason

    return True, None


@router.get(
    "/courses",
    response_model=list[CourseResponse],
    summary="List available courses",
    description="Returns all active courses filtered by the student's grade level.",
    responses={
        200: {"description": "List of courses"},
        401: {"description": "Not authenticated"},
    },
)
async def list_courses(
    user: OptionalUserDep,
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
):
    """List courses available to the current user.

    For students, returns courses matching their grade level with mastery summaries.
    For teachers/admins, returns all active courses.
    """
    grade_level = user.grade_level if user else None

    query = client.table("courses").select("*").eq("is_active", True)

    if grade_level is not None:
        query = query.eq("grade_level", grade_level)

    result = await query.order("grade_level").execute()

    courses = []
    for course in result.data:
        course_data = {
            **course,
            "mastery_summary": None,
        }

        # If authenticated student, compute mastery summary
        if user and user.role == "student":
            kcs_result = await client.table("knowledge_components").select(
                "id"
            ).eq("course_id", course["id"]).execute()

            kc_ids = [kc["id"] for kc in kcs_result.data]

            if kc_ids:
                mastery_result = await client.table("student_kc_mastery").select(
                    "kc_id, p_mastery"
                ).eq("student_id", user.id).in_("kc_id", kc_ids).execute()

                total = len(kc_ids)
                attempted = len(mastery_result.data)
                avg_mastery = (
                    sum(m["p_mastery"] for m in mastery_result.data) / attempted
                    if attempted > 0
                    else 0.0
                )

                course_data["mastery_summary"] = {
                    "total_kcs": total,
                    "attempted": attempted,
                    "avg_mastery": round(avg_mastery, 3),
                }

        courses.append(CourseResponse(**course_data))

    return courses


@router.get(
    "/kcs/{kc_id}",
    response_model=KCResponse,
    summary="Get Knowledge Component detail",
    description="Returns a single KC with lessons, quiz items, and the student's mastery state.",
    responses={
        200: {"description": "KC detail returned"},
        401: {"description": "Not authenticated"},
        404: {"description": "KC not found"},
    },
)
async def get_kc(
    kc_id: str,
    user: OptionalUserDep,
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
):
    """Get detailed information about a Knowledge Component.

    Includes lessons, quiz items, prerequisite information, and the
    student's current mastery state if authenticated.
    """
    # Fetch the KC
    kc_result = await client.table("knowledge_components").select("*").eq(
        "id", kc_id
    ).execute()

    if not kc_result.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "kc_not_found",
                "message_th": "ไม่พบบทเรียนนี้",
                "message_en": "Knowledge component not found",
            },
        )

    kc = kc_result.data[0]

    # Fetch lessons
    lessons_result = await client.table("lesson_templates").select("*").eq(
        "kc_id", kc_id
    ).order("version", desc=True).execute()

    lessons = [
        KCLesson(
            id=l["id"],
            body_md=l.get("body_md"),
            widget_refs=l.get("widget_refs", []),
            version=l.get("version", 1),
        )
        for l in lessons_result.data
    ]

    # Fetch quiz items
    quiz_result = await client.table("quiz_items").select("*").eq("kc_id", kc_id).execute()

    quiz_items = [
        QuizItem(
            id=q["id"],
            template=q.get("template", {}),
            answer_kind=q.get("answer_kind", "numeric"),
            difficulty=q.get("difficulty"),
        )
        for q in quiz_result.data
    ]

    # Build prerequisite details
    prereq_ids = kc.get("prerequisite_kc_ids") or []
    prerequisites: list[KCPrerequisite] = []
    is_unlocked = True
    unlock_reason: str | None = None

    if prereq_ids:
        prereq_result = await client.table("knowledge_components").select(
            "id, ipst_standard_code, name_th"
        ).in_("id", prereq_ids).execute()

        prereq_map = {p["id"]: p for p in prereq_result.data}

        for pid in prereq_ids:
            if pid in prereq_map:
                p = prereq_map[pid]
                is_mastered = False

                # Check mastery if student
                if user and user.role == "student":
                    mastery_result = await client.table("student_kc_mastery").select(
                        "p_mastery"
                    ).eq("student_id", user.id).eq("kc_id", pid).execute()

                    if mastery_result.data:
                        is_mastered = mastery_result.data[0]["p_mastery"] >= 0.7

                prerequisites.append(
                    KCPrerequisite(
                        id=p["id"],
                        ipst_standard_code=p["ipst_standard_code"],
                        name_th=p["name_th"],
                        is_mastered=is_mastered,
                    )
                )

        # Check if all prerequisites are met
        if user and user.role == "student" and user.grade_level is not None:
            is_unlocked, unlock_reason = await _check_kc_prerequisites(
                client, user.id, kc_id, prereq_ids, user.grade_level
            )

    # Get mastery state if student
    mastery_state = None
    if user and user.role == "student":
        mastery_result = await client.table("student_kc_mastery").select("*").eq(
            "student_id", user.id
        ).eq("kc_id", kc_id).execute()

        if mastery_result.data:
            m = mastery_result.data[0]
            mastery_state = {
                "p_mastery": float(m["p_mastery"]),
                "scaffolding_level": m.get("scaffolding_level", "Challenge"),
                "attempts": m.get("attempts", 0),
            }

    return KCResponse(
        id=kc["id"],
        course_id=kc["course_id"],
        ipst_standard_code=kc["ipst_standard_code"],
        name_th=kc["name_th"],
        name_en=kc.get("name_en"),
        description_th=kc.get("description_th"),
        description_en=kc.get("description_en"),
        grade_level=kc["grade_level"],
        prerequisite_kc_ids=prereq_ids,
        prerequisites=prerequisites,
        bkt_params=kc.get("bkt_params"),
        difficulty=kc.get("difficulty"),
        is_unlocked=is_unlocked,
        unlock_reason=unlock_reason,
        mastery=mastery_state,
        lessons=lessons,
        quiz_items=quiz_items,
    )


@router.get(
    "/kcs",
    response_model=list[KCResponse],
    summary="List Knowledge Components",
    description="Returns all KCs for a given course or grade level.",
    responses={
        200: {"description": "List of KCs"},
    },
)
async def list_kcs(
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    course_id: str | None = Query(None, description="Filter by course ID"),
    grade_level: int | None = Query(None, ge=7, le=12, description="Filter by grade level"),
    subject: str | None = Query(None, description="Filter by subject"),
):
    """List all KCs with optional filters."""
    query = client.table("knowledge_components").select("*")

    if course_id:
        query = query.eq("course_id", course_id)
    if grade_level:
        query = query.eq("grade_level", grade_level)

    result = await query.order("grade_level").execute()

    kcs = []
    for kc in result.data:
        kcs.append(
            KCResponse(
                id=kc["id"],
                course_id=kc["course_id"],
                ipst_standard_code=kc["ipst_standard_code"],
                name_th=kc["name_th"],
                name_en=kc.get("name_en"),
                description_th=kc.get("description_th"),
                description_en=kc.get("description_en"),
                grade_level=kc["grade_level"],
                prerequisite_kc_ids=kc.get("prerequisite_kc_ids") or [],
                bkt_params=kc.get("bkt_params"),
                difficulty=kc.get("difficulty"),
                is_unlocked=True,
            )
        )

    return kcs