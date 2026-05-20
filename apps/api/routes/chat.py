"""Chat routes for kidpen.space API.

POST /v1/chat/init - Initialize chat session, returns session_id + history
POST /v1/chat/stream - SSE stream for chat messages
"""

from __future__ import annotations

import json
import logging
import uuid
from typing import Annotated, Any, AsyncGenerator

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from supabase import AsyncClient

from apps.api.lib.sse import SSEFormatter
from apps.api.lib.thai_redact import redact_pii
from apps.api.middleware.auth import AuthUser, get_current_user, get_supabase_client

logger = logging.getLogger(__name__)


router = APIRouter(prefix="/v1/chat", tags=["chat"])


# Request/Response Models

class ChatInitRequest(BaseModel):
    """Request body for chat session initialization."""

    kc_id: str | None = Field(
        default=None,
        description="Knowledge Component ID to focus the chat on",
    )
    course_id: str | None = Field(
        default=None,
        description="Course ID for broader course context",
    )
    scaffolding_level: str = Field(
        default="Guided",
        description="Scaffolding level: Atomic, Narrowing, Guided, or Challenge",
    )


class ChatMessage(BaseModel):
    """A single chat message."""

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    role: str = Field(description="Role: user or assistant")
    content: str = Field(description="Message content")
    created_at: str = Field(default_factory=lambda: None)


class ChatSessionResponse(BaseModel):
    """Response from chat session initialization."""

    session_id: str = Field(description="Unique session identifier")
    kc_id: str | None = Field(default=None, description="Associated KC if any")
    history: list[ChatMessage] = Field(
        default_factory=list,
        description="Previous messages in this session",
    )
    mastery_state: dict | None = Field(
        default=None,
        description="Current mastery state for the KC",
    )


class ChatStreamRequest(BaseModel):
    """Request body for chat streaming."""

    session_id: str = Field(description="Chat session ID")
    message: str = Field(description="User's message")
    kc_id: str | None = Field(default=None, description="Current KC context")
    trace_id: str | None = Field(default=None, description="Trace ID for observability")
    scaffolding_level: str = Field(
        default="Guided",
        description="Current scaffolding level",
    )


# Thai error messages for user-facing errors
THAI_ERROR_MESSAGES: dict[str, str] = {
    "model_timeout": "ครูยังตื่นไม่ค่อยทัน ลองอีกครั้บใน 1 นาทีนะ",
    "model_unavailable": "ครูยังตื่นไม่ค่อยทัน ลองอีกครั้งใน 1 นาทีนะ",
    "rate_limited": "ระบบกำลังยุ่ง ลองอีกครั้งในสักครู่นะ",
    "cost_cap_exceeded": "วันนี้ใช้เรียนเยอะแล้ว พรุ่งนี้มาต่อนะ",
    "session_not_found": "ไม่พบการสนทนานี้ ลองเริ่มใหม่นะ",
    "kc_locked": "ต้องเรียนบทก่อนหน้าให้จบก่อนนะ",
    "account_suspended": "บัญชีถูกระงับชั่วคราว ติดต่อผู้ดูแลระบบ",
    "invalid_request": "คำขอไม่ถูกต้อง ลองใหม่นะ",
    "internal_error": "มีบางอย่างผิดพลาด ลองอีกครั้งในสักครู่",
}


def _get_thai_error(code: str) -> str:
    """Get Thai error message for a given error code."""
    return THAI_ERROR_MESSAGES.get(code, THAI_ERROR_MESSAGES["internal_error"])


def _build_error_frame(code: str, message_th: str | None = None) -> tuple[str, dict[str, Any]]:
    """Build an error frame for SSE stream."""
    return (
        "error",
        {
            "code": code,
            "message_th": message_th or _get_thai_error(code),
        },
    )


async def _get_or_create_chat_session(
    client: AsyncClient,
    user_id: str,
    kc_id: str | None,
    course_id: str | None,
    scaffolding_level: str,
) -> dict[str, Any]:
    """Get existing or create new chat session."""
    # Try to find existing active session
    query = (
        client.table("chat_sessions")
        .select("*")
        .eq("student_id", user_id)
        .eq("is_active", True)
        .order("created_at", desc=True)
        .limit(1)
    )

    if kc_id:
        query = query.eq("kc_id", kc_id)
    elif course_id:
        query = query.eq("course_id", course_id)

    result = await query.execute()

    if result.data:
        return result.data[0]

    # Create new session
    session_data = {
        "student_id": user_id,
        "kc_id": kc_id,
        "course_id": course_id,
        "scaffolding_level": scaffolding_level,
        "is_active": True,
    }

    create_result = await client.table("chat_sessions").insert(session_data).execute()

    return create_result.data[0]


async def _get_session_history(
    client: AsyncClient,
    session_id: str,
) -> list[ChatMessage]:
    """Get chat history for a session."""
    result = await (
        client.table("chat_messages")
        .select("*")
        .eq("session_id", session_id)
        .order("created_at")
        .execute()
    )

    return [
        ChatMessage(
            id=msg["id"],
            role=msg["role"],
            content=msg["content"],
            created_at=msg["created_at"],
        )
        for msg in result.data
    ]


async def _get_mastery_state(
    client: AsyncClient,
    student_id: str,
    kc_id: str,
) -> dict | None:
    """Get mastery state for a student on a KC."""
    result = await (
        client.table("student_kc_mastery")
        .select("*")
        .eq("student_id", student_id)
        .eq("kc_id", kc_id)
        .execute()
    )

    if not result.data:
        return None

    m = result.data[0]
    return {
        "p_mastery": float(m["p_mastery"]),
        "scaffolding_level": m.get("scaffolding_level", "Challenge"),
        "attempts": m.get("attempts", 0),
    }


async def _save_message(
    client: AsyncClient,
    session_id: str,
    role: str,
    content: str,
) -> ChatMessage:
    """Save a chat message to the database."""
    message_data = {
        "session_id": session_id,
        "role": role,
        "content": content,
    }

    result = await client.table("chat_messages").insert(message_data).execute()
    msg = result.data[0]

    return ChatMessage(
        id=msg["id"],
        role=msg["role"],
        content=msg["content"],
        created_at=msg["created_at"],
    )


async def _get_llm_response_stream(
    client: AsyncClient,
    user_id: str,
    kc_id: str | None,
    session_history: list[ChatMessage],
    user_message: str,
    scaffolding_level: str,
    trace_id: str | None,
) -> AsyncGenerator[tuple[str, dict[str, Any]], None]:
    """Generate LLM response stream for the chat.

    This is a placeholder implementation that demonstrates the expected
    streaming pattern. In production, this would call the actual LLM service.
    """
    from apps.api.lib.config import get_settings

    settings = get_settings()

    # Build messages for LLM
    messages = []

    # System prompt based on scaffolding level
    scaffolding_instructions = {
        "Atomic": "ให้คำแนะนำทีละขั้นตอนเล็กมาก อธิบายแต่ละแนวคิดอย่างละเอียด",
        "Narrowing": "ให้คำแนะนำทีละขั้น มีทางเลือกให้น้อยลง",
        "Guided": "ให้คำแนะนำที่ชัดเจน มีตัวอย่างประกอบ",
        "Challenge": "ให้โจทย์ที่ท้าทาย ตอบคำถามนำ อย่าให้คำตอบง่ายๆ",
    }

    system_prompt = (
        "คุณคือติวเตอร์ Socratic สำหรับนักเรียนไทย\n"
        f"ระดับการสอน: {scaffolding_instructions.get(scaffolding_level, 'Guided')}\n"
        "ใช้วิธีการตั้งคำถามนำ ไม่ให่คำตอบตรงๆ\n"
        "ถ้านักเรียนผิด อย่าบอกว่าผิด ให้ถามนำไปทีละขั้น\n"
        "ตอบเป็นภาษาไทย มีอารมณ์ขันเล็กน้อย"
    )

    messages.append({"role": "system", "content": system_prompt})

    # Add session history
    for msg in session_history:
        messages.append({"role": msg.role, "content": msg.content})

    # Add current user message (with PII redaction)
    redacted = redact_pii(user_message)
    if not redacted.is_safe:
        logger.info(
            "PII redaction applied to user message",
            redaction_types=[r.type for r in redacted.redactions],
        )
    messages.append({"role": "user", "content": redacted.redacted_text})

    # Try to get LLM response
    try:
        import httpx

        model = "anthropic/claude-sonnet-4-5"
        provider_url = settings.LITELLM_GATEWAY_URL or "https://api.anthropic.com/v1/messages"

        # For LiteLLM gateway
        if settings.LITELLM_GATEWAY_URL:
            async with httpx.AsyncClient(timeout=60.0) as http_client:
                response = await http_client.post(
                    f"{settings.LITELLM_GATEWAY_URL}/v1/chat/completions",
                    json={
                        "model": "gpt-4o-mini",
                        "messages": messages,
                        "stream": True,
                    },
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                )
                response.raise_for_status()

                async for line in response.aiter_lines():
                    if line.startswith("data: "):
                        data = json.loads(line[6:])
                        if data.get("choices"):
                            delta = data["choices"][0].get("delta", {})
                            if delta.get("content"):
                                yield (
                                    "text",
                                    {"content": delta["content"], "trace_id": trace_id or ""},
                                )

        else:
            # Direct to OpenAI-compatible endpoint
            async with httpx.AsyncClient(timeout=60.0) as http_client:
                response = await http_client.post(
                    "https://api.anthropic.com/v1/messages",
                    json={
                        "model": "claude-sonnet-4-5",
                        "messages": messages,
                        "max_tokens": 1024,
                    },
                    headers={
                        "x-api-key": settings.OPENAI_API_KEY,
                        "anthropic-version": "2023-06-01",
                        "content-type": "application/json",
                    },
                )
                response.raise_for_status()
                result = response.json()

                if result.get("content"):
                    for block in result["content"]:
                        if block.get("type") == "text":
                            yield (
                                "text",
                                {"content": block["text"], "trace_id": trace_id or ""},
                            )

    except httpx.TimeoutException:
        yield _build_error_frame("model_timeout")
    except httpx.HTTPStatusError as e:
        if e.response.status_code == 429:
            yield _build_error_frame("rate_limited")
        else:
            yield _build_error_frame("model_unavailable")
    except Exception:
        yield _build_error_frame("internal_error")


@router.post(
    "/init",
    response_model=ChatSessionResponse,
    summary="Initialize chat session",
    description="Creates or resumes a chat session for the authenticated user.",
    responses={
        200: {"description": "Session initialized with history"},
        401: {"description": "Not authenticated"},
        404: {"description": "KC or course not found"},
    },
)
async def init_chat(
    request: ChatInitRequest,
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
):
    """Initialize a new chat session or resume an existing one.

    Returns the session_id and any existing conversation history.
    """
    # Validate user is a student
    if current_user.role != "student":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "forbidden",
                "message_th": "เฉพาะนักเรียนเท่านั้นที่ใช้งานได้",
                "message_en": "Only students can use the chat",
            },
        )

    # Validate KC exists if provided
    if request.kc_id:
        kc_result = await (
            client.table("knowledge_components")
            .select("id, name_th")
            .eq("id", request.kc_id)
            .execute()
        )
        if not kc_result.data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={
                    "code": "kc_not_found",
                    "message_th": "ไม่พบบทเรียนนี้",
                    "message_en": "Knowledge component not found",
                },
            )

    # Validate course exists if provided
    if request.course_id:
        course_result = await (
            client.table("courses")
            .select("id, name_th")
            .eq("id", request.course_id)
            .execute()
        )
        if not course_result.data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={
                    "code": "course_not_found",
                    "message_th": "ไม่พบคอร์สนี้",
                    "message_en": "Course not found",
                },
            )

    # Get or create session
    session = await _get_or_create_chat_session(
        client,
        current_user.id,
        request.kc_id,
        request.course_id,
        request.scaffolding_level,
    )

    # Get session history
    history = await _get_session_history(client, session["id"])

    # Get mastery state if KC is specified
    mastery_state = None
    if request.kc_id:
        mastery_state = await _get_mastery_state(client, current_user.id, request.kc_id)

    return ChatSessionResponse(
        session_id=session["id"],
        kc_id=request.kc_id,
        history=history,
        mastery_state=mastery_state,
    )


@router.post(
    "/stream",
    summary="Stream chat response",
    description="SSE stream for chat messages with frame types: text, widget, mastery, safety, done, error",
    responses={
        200: {"description": "SSE stream of chat response frames"},
        401: {"description": "Not authenticated"},
        404: {"description": "Session not found"},
    },
)
async def stream_chat(
    request: ChatStreamRequest,
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
):
    """Stream chat response using Server-Sent Events.

    Frame types:
    - text: Regular text response chunks
    - widget: Interactive widget to display
    - mastery: Updated mastery state
    - safety: Safety flag or warning
    - done: Final frame with trace_id
    - error: Error occurred during streaming
    """
    if current_user.role != "student":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "forbidden",
                "message_th": "เฉพาะนักเรียนเท่านั้นที่ใช้งานได้",
                "message_en": "Only students can use the chat",
            },
        )

    # Verify session exists and belongs to user
    session_result = await (
        client.table("chat_sessions")
        .select("*")
        .eq("id", request.session_id)
        .eq("student_id", current_user.id)
        .eq("is_active", True)
        .execute()
    )

    if not session_result.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "session_not_found",
                "message_th": "ไม่พบการสนทนานี้ ลองเริ่มใหม่นะ",
                "message_en": "Session not found",
            },
        )

    session = session_result.data[0]
    session_kc_id = session.get("kc_id") or request.kc_id

    # Get session history
    history = await _get_session_history(client, request.session_id)

    # Generate and yield LLM response
    async def generate_frames():
        trace_id = request.trace_id or str(uuid.uuid4())
        response_text = ""

        try:
            async for frame_type, frame_data in _get_llm_response_stream(
                client,
                current_user.id,
                session_kc_id,
                history,
                request.message,
                request.scaffolding_level,
                trace_id,
            ):
                if frame_type == "error":
                    yield (str(uuid.uuid4()), frame_type, frame_data)
                    return

                yield (str(uuid.uuid4()), frame_type, frame_data)
                response_text += frame_data.get("content", "")

            # Save user message
            await _save_message(client, request.session_id, "user", request.message)

            # Save assistant response
            if response_text:
                await _save_message(client, request.session_id, "assistant", response_text)

            # Send updated mastery state if KC is involved
            if session_kc_id:
                mastery_state = await _get_mastery_state(client, current_user.id, session_kc_id)
                if mastery_state:
                    yield (
                        str(uuid.uuid4()),
                        "mastery",
                        {"mastery": mastery_state, "trace_id": trace_id},
                    )

            # Send done frame
            yield (
                str(uuid.uuid4()),
                "done",
                {
                    "trace_id": trace_id,
                    "session_id": request.session_id,
                },
            )

        except Exception as e:
            yield (
                str(uuid.uuid4()),
                "error",
                {
                    "code": "internal_error",
                    "message_th": "มีบางอย่างผิดพลาด ลองอีกครั้งในสักครู่",
                    "detail": str(e) if __debug__ else None,
                },
            )

    return SSEFormatter.sse_stream(generate_frames())


@router.get(
    "/sessions",
    summary="List user's chat sessions",
    description="Returns all chat sessions for the authenticated student.",
    responses={
        200: {"description": "List of chat sessions"},
        401: {"description": "Not authenticated"},
    },
)
async def list_sessions(
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
    limit: int = Query(20, ge=1, le=100, description="Number of sessions to return"),
):
    """List all chat sessions for the current user."""
    if current_user.role != "student":
        return []

    result = await (
        client.table("chat_sessions")
        .select("*")
        .eq("student_id", current_user.id)
        .eq("is_active", True)
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
    )

    sessions = []
    for session in result.data:
        sessions.append(
            {
                "session_id": session["id"],
                "kc_id": session.get("kc_id"),
                "course_id": session.get("course_id"),
                "scaffolding_level": session.get("scaffolding_level", "Guided"),
                "created_at": session["created_at"],
            }
        )

    return sessions