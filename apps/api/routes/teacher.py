"""Teacher routes for kidpen.space API.

GET /v1/teacher/classes - List teacher's classes with student counts
GET /v1/teacher/classes/{classId}/heatmap - Mastery heatmap (students x KCs)
GET /v1/teacher/safety - Safety queue (escalated events only)
PATCH /v1/teacher/safety/{eventId} - Mark reviewed/escalate with notes

Authorization: Derive from teacher_classes join
Return 403 for out-of-class access
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from supabase import AsyncClient

from apps.api.middleware.auth import AuthUser, get_current_user, get_supabase_client


router = APIRouter(prefix="/v1/teacher", tags=["teacher"])


# ============================================================================
# Pydantic Models
# ============================================================================


class ClassListItem(BaseModel):
    """Single class item in list response."""

    class_id: str = Field(description="Class UUID")
    name_th: str = Field(description="Class name in Thai")
    grade_level: int = Field(description="Grade level (7-12)")
    student_count: int = Field(description="Number of students enrolled")


class HeatmapCell(BaseModel):
    """Single cell in the mastery heatmap."""

    student_id: str = Field(description="Student UUID")
    student_name: str = Field(description="Student display name")
    kc_id: str = Field(description="Knowledge Component UUID")
    kc_name: str = Field(description="KC name (Thai or English)")
    p_mastery: float = Field(ge=0, le=1, description="Mastery probability")
    scaffolding_level: str = Field(description="Current scaffolding level")
    last_activity_at: Optional[str] = Field(
        default=None,
        description="ISO timestamp of last activity",
    )


class SafetyEventItem(BaseModel):
    """Single safety event in queue."""

    id: str = Field(description="Event UUID")
    student_id: str = Field(description="Student UUID")
    student_name: str = Field(description="Student display name (anonymized if not escalated)")
    category: str = Field(description="Event category (distress, unsafe_content, etc.)")
    severity: int = Field(ge=1, le=5, description="Severity level (1-5)")
    redacted_preview: str = Field(description="PII-redacted event preview")
    status: str = Field(description="Event status: open, reviewed, escalated")
    created_at: str = Field(description="ISO timestamp when event was created")
    interaction_id: Optional[str] = Field(default=None, description="Related interaction UUID")
    reviewed_at: Optional[str] = Field(default=None, description="ISO timestamp when reviewed")
    reviewed_by: Optional[str] = Field(default=None, description="Reviewer user ID")
    review_notes: Optional[str] = Field(default=None, description="Review notes")


class UpdateSafetyEventRequest(BaseModel):
    """Request to update a safety event."""

    event_id: str = Field(description="Event UUID (must match path param)")
    status: str = Field(description="New status: reviewed or escalated")
    notes: Optional[str] = Field(default=None, description="Optional review notes")

    def model_post_init(self, __context) -> None:
        if self.status not in ["reviewed", "escalated"]:
            raise ValueError("status must be 'reviewed' or 'escalated'")


class UpdateSafetyEventResponse(BaseModel):
    """Response from safety event update."""

    success: bool = Field(description="Whether update succeeded")
    event_id: str = Field(description="Event UUID")
    status: str = Field(description="New status")
    reviewed_at: str = Field(description="ISO timestamp of update")


# ============================================================================
# Helpers
# ============================================================================


async def _verify_teacher_owns_class(
    client: AsyncClient,
    teacher_id: str,
    class_id: str,
) -> bool:
    """Verify that a teacher owns a specific class.

    Returns True if teacher teaches this class, False otherwise.
    """
    result = await (
        client.table("teacher_classes")
        .select("teacher_id")
        .eq("teacher_id", teacher_id)
        .eq("class_id", class_id)
        .limit(1)
        .execute()
    )
    return len(result.data) > 0


async def _get_teacher_class_ids(
    client: AsyncClient,
    teacher_id: str,
) -> list[str]:
    """Get list of class IDs that a teacher owns."""
    result = await (
        client.table("teacher_classes")
        .select("class_id")
        .eq("teacher_id", teacher_id)
        .execute()
    )
    return [r["class_id"] for r in result.data]


async def _get_student_ids_in_class(
    client: AsyncClient,
    class_id: str,
) -> list[str]:
    """Get all student user IDs enrolled in a class."""
    result = await (
        client.table("class_enrollments")
        .select("student_id")
        .eq("class_id", class_id)
        .eq("status", "active")
        .execute()
    )
    return [r["student_id"] for r in result.data]


# ============================================================================
# API Endpoints
# ============================================================================


@router.get(
    "/classes",
    response_model=list[ClassListItem],
    summary="List teacher's classes",
    description="Returns all classes assigned to the calling teacher with student counts.",
    responses={
        200: {"description": "List of classes returned"},
        401: {"description": "Not authenticated"},
        403: {"description": "Not a teacher"},
    },
)
async def list_classes(
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
):
    """List all classes for the authenticated teacher.

    Returns classes from teacher_classes join with student enrollment counts.
    """
    # Get teacher's class IDs
    class_ids = await _get_teacher_class_ids(client, current_user.id)

    if not class_ids:
        return []

    # Fetch classes with student counts
    result = await (
        client.table("classes")
        .select("id, name_th, grade_level")
        .in_("id", class_ids)
        .execute()
    )

    # Get student counts per class
    classes: list[ClassListItem] = []
    for cls in result.data:
        # Count active enrollments
        count_result = await (
            client.table("class_enrollments")
            .select("id", count="exact")
            .eq("class_id", cls["id"])
            .eq("status", "active")
            .execute()
        )
        student_count = count_result.count or 0

        classes.append(ClassListItem(
            class_id=cls["id"],
            name_th=cls.get("name_th", "Unnamed Class"),
            grade_level=cls.get("grade_level", 7),
            student_count=student_count,
        ))

    return classes


@router.get(
    "/classes/{class_id}/heatmap",
    response_model=list[HeatmapCell],
    summary="Get class mastery heatmap",
    description="Returns mastery data for all students and KCs in a class.",
    responses={
        200: {"description": "Heatmap data returned"},
        401: {"description": "Not authenticated"},
        403: {"description": "Teacher does not own this class"},
        404: {"description": "Class not found"},
    },
)
async def get_heatmap(
    class_id: str,
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
    kc_filter: Optional[str] = Query(
        None,
        description="Filter by specific KC ID",
    ),
    student_filter: Optional[str] = Query(
        None,
        description="Filter by specific student ID",
    ),
):
    """Get mastery heatmap for a class.

    Returns a 2D grid of [student_id][kc_id] -> p_mastery mapping.
    Only returns data for students enrolled in the class.
    """
    # Validate UUID format
    try:
        uuid.UUID(class_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "invalid_class_id", "message": "Invalid class ID format"},
        )

    # Verify teacher owns this class
    if not await _verify_teacher_owns_class(client, current_user.id, class_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "not_class_owner", "message": "You do not teach this class"},
        )

    # Get student IDs in class
    student_ids = await _get_student_ids_in_class(client, class_id)
    if not student_ids:
        return []

    # Build query for mastery data
    query = (
        client.table("student_kc_mastery")
        .select(
            "student_id, kc_id, p_mastery, scaffolding_level, last_attempt_at, "
            "user_profiles!student_id(display_name), "
            "knowledge_components!kc_id(id, name_th, name_en)"
        )
        .in_("student_id", student_ids)
    )

    if kc_filter:
        query = query.eq("kc_id", kc_filter)
    if student_filter:
        query = query.eq("student_id", student_filter)

    result = await query.execute()

    # Transform to heatmap cells
    cells: list[HeatmapCell] = []
    for record in result.data:
        # Handle join data
        student_profile = record.get("user_profiles")
        student_name = student_profile.get("display_name") if isinstance(student_profile, dict) else "Unknown"

        kc = record.get("knowledge_components")
        kc_name = ""
        if isinstance(kc, dict):
            kc_name = kc.get("name_th") or kc.get("name_en", "")

        cells.append(HeatmapCell(
            student_id=record["student_id"],
            student_name=student_name or "Unknown",
            kc_id=record["kc_id"],
            kc_name=kc_name,
            p_mastery=float(record.get("p_mastery", 0.0)),
            scaffolding_level=record.get("scaffolding_level", "Challenge"),
            last_activity_at=record.get("last_attempt_at"),
        ))

    return cells


@router.get(
    "/safety",
    response_model=list[SafetyEventItem],
    summary="Get safety queue",
    description="Returns safety events for the teacher's classes (escalated events only, severity >= 3).",
    responses={
        200: {"description": "Safety events returned"},
        401: {"description": "Not authenticated"},
        403: {"description": "Not a teacher"},
    },
)
async def get_safety_queue(
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
    severity_filter: Optional[int] = Query(
        None,
        ge=1,
        le=5,
        description="Filter by minimum severity",
    ),
    category_filter: Optional[str] = Query(
        None,
        description="Filter by event category",
    ),
    status_filter: Optional[str] = Query(
        None,
        description="Filter by status (open, reviewed, escalated)",
    ),
):
    """Get safety queue for the teacher's classes.

    Only returns events with severity >= 3 (escalated).
    Student names are anonymized unless status is escalated.
    """
    # Get teacher's class IDs
    class_ids = await _get_teacher_class_ids(client, current_user.id)
    if not class_ids:
        return []

    # Get student IDs in these classes
    result = await (
        client.table("class_enrollments")
        .select("student_id")
        .in_("class_id", class_ids)
        .eq("status", "active")
        .execute()
    )
    student_ids = list(set(r["student_id"] for r in result.data))

    if not student_ids:
        return []

    # Fetch safety events for these students (severity >= 3)
    query = (
        client.table("safety_events")
        .select(
            "id, student_id, category, severity, redacted_preview, status, "
            "created_at, interaction_id, reviewed_at, reviewed_by, review_notes, "
            "user_profiles!student_id(display_name)"
        )
        .in_("student_id", student_ids)
        .gte("severity", 3)
    )

    if severity_filter is not None:
        query = query.gte("severity", severity_filter)
    if category_filter:
        query = query.eq("category", category_filter)
    if status_filter:
        query = query.eq("status", status_filter)

    query = query.order("created_at", desc=True)
    events_result = await query.execute()

    # Transform to response items
    events: list[SafetyEventItem] = []
    for event in events_result.data:
        profile = event.get("user_profiles")
        raw_student_name = profile.get("display_name") if isinstance(profile, dict) else None

        # Anonymize student name unless escalated
        if event.get("status") == "escalated" and raw_student_name:
            student_name = raw_student_name
        elif raw_student_name:
            student_name = _anonymize_name(raw_student_name)
        else:
            student_name = "Unknown Student"

        events.append(SafetyEventItem(
            id=event["id"],
            student_id=event["student_id"],
            student_name=student_name,
            category=event.get("category", "unknown"),
            severity=event.get("severity", 3),
            redacted_preview=event.get("redacted_preview", ""),
            status=event.get("status", "open"),
            created_at=event.get("created_at", ""),
            interaction_id=event.get("interaction_id"),
            reviewed_at=event.get("reviewed_at"),
            reviewed_by=event.get("reviewed_by"),
            review_notes=event.get("review_notes"),
        ))

    return events


def _anonymize_name(name: str) -> str:
    """Anonymize a student's name for privacy."""
    if not name:
        return "Unknown"
    # Keep first character and replace rest with asterisks
    if len(name) <= 1:
        return "*"
    return name[0] + "*" * (len(name) - 1)


@router.patch(
    "/safety/{event_id}",
    response_model=UpdateSafetyEventResponse,
    summary="Update safety event",
    description="Mark a safety event as reviewed or escalated with optional notes.",
    responses={
        200: {"description": "Event updated successfully"},
        401: {"description": "Not authenticated"},
        403: {"description": "Not authorized to update this event"},
        404: {"description": "Event not found"},
        422: {"description": "Invalid request body"},
    },
)
async def update_safety_event(
    event_id: str,
    request: UpdateSafetyEventRequest,
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
):
    """Update a safety event status (reviewed/escalated).

    This action is audit-logged with reviewer ID and timestamp.
    """
    # Validate event_id matches body
    if request.event_id != event_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "event_id_mismatch", "message": "Event ID in body must match path"},
        )

    # Fetch the event
    event_result = await (
        client.table("safety_events")
        .select("id, student_id, status, category, severity")
        .eq("id", event_id)
        .limit(1)
        .execute()
    )

    if not event_result.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "event_not_found", "message": "Safety event not found"},
        )

    event = event_result.data[0]

    # Verify teacher has access to this student (via class enrollment)
    class_ids = await _get_teacher_class_ids(client, current_user.id)
    if not class_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "not_authorized", "message": "You do not have access to this event"},
        )

    # Get student's class
    enrollment_result = await (
        client.table("class_enrollments")
        .select("class_id")
        .eq("student_id", event["student_id"])
        .eq("status", "active")
        .limit(1)
        .execute()
    )

    if not enrollment_result.data:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "not_authorized", "message": "You do not have access to this event"},
        )

    student_class_id = enrollment_result.data[0]["class_id"]
    if student_class_id not in class_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "not_class_owner", "message": "You do not teach this student's class"},
        )

    # Update the event
    now = datetime.utcnow().isoformat() + "Z"
    update_data: dict = {
        "status": request.status,
        "reviewed_at": now,
        "reviewed_by": current_user.id,
    }
    if request.notes:
        update_data["review_notes"] = request.notes

    await (
        client.table("safety_events")
        .update(update_data)
        .eq("id", event_id)
        .execute()
    )

    # Audit log the review action
    audit_record = {
        "id": str(uuid.uuid4()),
        "event_id": event_id,
        "action": request.status,
        "actor_id": current_user.id,
        "actor_role": current_user.role,
        "notes": request.notes,
        "previous_status": event["status"],
        "category": event.get("category"),
        "severity": event.get("severity"),
    }
    await client.table("safety_review_audit_log").insert(audit_record).execute()

    return UpdateSafetyEventResponse(
        success=True,
        event_id=event_id,
        status=request.status,
        reviewed_at=now,
    )