"""Server-Sent Events utilities for kidpen.space API."""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from typing import Any, AsyncGenerator, AsyncIterator

import redis.asyncio as redis
from fastapi import Request
from fastapi.responses import StreamingResponse

from apps.api.lib.config import get_settings


logger = logging.getLogger(__name__)


class SSEFormatter:
    """Formats data as SSE-compatible strings."""

    @staticmethod
    def format(id_: str | None, event: str, data: dict[str, Any]) -> str:
        """Format a dictionary as an SSE frame."""
        lines = []
        if id_:
            lines.append(f"id: {id_}")
        if event:
            lines.append(f"event: {event}")
        json_data = json.dumps(data, ensure_ascii=False)
        for line in json_data.split("\n"):
            lines.append(f"data: {line}")
        lines.append("")
        return "\n".join(lines) + "\n"

    @staticmethod
    def keepalive() -> str:
        """Generate a keepalive comment."""
        return ": keepalive\n\n"


# Redis pub/sub channel names
def get_session_channel(session_id: str) -> str:
    """Get Redis channel name for a session."""
    return f"sse:session:{session_id}"


async def sse_stream(
    frames: AsyncGenerator[tuple[str, str, dict[str, Any]], None],
    request: Request | None = None,
) -> StreamingResponse:
    """
    Stream SSE frames from an async generator.

    Args:
        frames: Generator yielding (event_type, data_dict) tuples.
                An optional third element can be a custom event_id.
        request: Optional FastAPI request for Last-Event-ID header.

    Yields:
        StreamingResponse with text/event-stream content type.
    """
    # Get Last-Event-ID for reconnection support
    last_event_id: str | None = None
    if request is not None:
        last_event_id = request.headers.get("Last-Event-ID")

    async def generate():
        # If reconnecting, skip frames up to last event ID
        skip_count = 0
        if last_event_id:
            # Simple reconnect: skip events before last received
            logger.debug(f"Reconnecting from Last-Event-ID: {last_event_id}")

        try:
            async for frame in frames:
                if len(frame) == 3:
                    event_id, event_type, data = frame
                else:
                    event_type, data = frame  # type: ignore[misc]
                    event_id = str(uuid.uuid4())

                # Skip events that were already sent (reconnection support)
                if last_event_id and skip_count > 0:
                    skip_count -= 1
                    continue

                yield SSEFormatter.format(event_id, event_type, data).encode("utf-8")

            # Send final done event
            yield SSEFormatter.format(str(uuid.uuid4()), "done", {"trace_id": ""}).encode("utf-8")
        except asyncio.CancelledError:
            logger.debug("SSE stream cancelled by client")
            raise

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


async def sse_stream_with_keepalive(
    frames: AsyncGenerator[tuple[str, str, dict[str, Any]], None],
    request: Request | None = None,
    keepalive_interval: int = 30,
) -> StreamingResponse:
    """
    Stream SSE frames with periodic keepalive heartbeats.

    Args:
        frames: Generator yielding (event_type, data_dict) tuples.
        request: Optional FastAPI request for Last-Event-ID header.
        keepalive_interval: Seconds between keepalive comments (default 30s).

    Yields:
        StreamingResponse with text/event-stream content type.
    """
    last_event_id: str | None = None
    if request is not None:
        last_event_id = request.headers.get("Last-Event-ID")

    async def generate():
        try:
            async for frame in frames:
                if len(frame) == 3:
                    event_id, event_type, data = frame
                else:
                    event_type, data = frame  # type: ignore[misc]
                    event_id = str(uuid.uuid4())

                yield SSEFormatter.format(event_id, event_type, data).encode("utf-8")

                # Send keepalive after each frame
                yield SSEFormatter.keepalive().encode("utf-8")

            # Send final done event
            yield SSEFormatter.format(str(uuid.uuid4()), "done", {"trace_id": ""}).encode("utf-8")

        except asyncio.CancelledError:
            logger.debug("SSE stream with keepalive cancelled by client")
            raise

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# Redis pub/sub SSE streaming

_redis_client: redis.Redis | None = None


async def get_redis_client() -> redis.Redis:
    """Get or create Redis client for pub/sub."""
    global _redis_client
    if _redis_client is None:
        settings = get_settings()
        _redis_client = redis.from_url(
            settings.REDIS_URL,
            encoding="utf-8",
            decode_responses=True,
        )
    return _redis_client


async def close_redis_client() -> None:
    """Close the Redis client."""
    global _redis_client
    if _redis_client is not None:
        await _redis_client.close()
        _redis_client = None


async def sse_pubsub_stream(
    session_id: str,
    request: Request | None = None,
) -> StreamingResponse:
    """
    Stream SSE events via Redis pub/sub.

    This enables multiple API instances to broadcast events to connected clients.

    Args:
        session_id: Unique session identifier for the pub/sub channel.
        request: Optional FastAPI request for Last-Event-ID header.

    Returns:
        StreamingResponse that receives events from Redis pub/sub.
    """
    last_event_id: str | None = None
    if request is not None:
        last_event_id = request.headers.get("Last-Event-ID")

    channel = get_session_channel(session_id)
    client = await get_redis_client()
    pubsub = client.pubsub()
    await pubsub.subscribe(channel)

    async def generate() -> AsyncIterator[bytes]:
        try:
            # Send initial connection confirmation
            yield SSEFormatter.format(str(uuid.uuid4()), "connected", {"session_id": session_id}).encode("utf-8")

            # For reconnect, we could implement a message buffer in Redis
            # For now, just start fresh on reconnect
            if last_event_id:
                logger.debug(f"Reconnecting to session {session_id} from Last-Event-ID: {last_event_id}")

            # Keepalive task
            keepalive_task: asyncio.Task | None = None

            async def send_keepalive():
                while True:
                    await asyncio.sleep(30)
                    yield SSEFormatter.keepalive().encode("utf-8")

            async def listen_messages():
                async for message in pubsub.listen():
                    if message["type"] == "message":
                        data = json.loads(message["data"])
                        event_type = data.get("event", "text")
                        event_id = data.get("id", str(uuid.uuid4()))
                        event_data = data.get("data", {})

                        yield SSEFormatter.format(event_id, event_type, event_data).encode("utf-8")

                        # Send keepalive after each message
                        yield SSEFormatter.keepalive().encode("utf-8")

            # Combine message listening with keepalive
            listen_iter = listen_messages()
            keepalive_iter = send_keepalive()

            try:
                async for chunk in listen_iter:
                    yield chunk
            finally:
                await pubsub.unsubscribe(channel)

        except asyncio.CancelledError:
            logger.debug(f"SSE pubsub stream cancelled for session {session_id}")
            raise
        finally:
            await pubsub.close()

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


async def publish_sse_event(session_id: str, event_type: str, data: dict[str, Any], event_id: str | None = None) -> None:
    """
    Publish an SSE event to a session's Redis channel.

    Args:
        session_id: Session identifier.
        event_type: SSE event type (text, widget, mastery, safety, done, error).
        data: Event payload data.
        event_id: Optional event ID (generated if not provided).
    """
    client = await get_redis_client()
    channel = get_session_channel(session_id)

    message = json.dumps({
        "id": event_id or str(uuid.uuid4()),
        "event": event_type,
        "data": data,
    }, ensure_ascii=False)

    await client.publish(channel, message)


# Frame type constants matching the SSE spec
class FrameType:
    """SSE frame type constants."""

    TEXT = "text"
    WIDGET = "widget"
    MASTERY = "mastery"
    SAFETY = "safety"
    DONE = "done"
    ERROR = "error"


# Thai error messages for user-facing errors
THAI_ERROR_MESSAGES: dict[str, str] = {
    "model_timeout": "ครูยังตื่นไม่ค่อยทัน, ลองอีกครั้งใน 1 นาทีนะ",
    "model_unavailable": "ครูยังตื่นไม่ค่อยทัน, ลองอีกครั้งใน 1 นาทีนะ",
    "rate_limited": "ระบบกำลังยุ่ง ลองอีกครั้งในสักครู่นะ",
    "cost_cap_exceeded": "วันนี้ใช้เรียนเยอะแล้ว พรุ่งนี้มาต่อนะ",
    "session_not_found": "ไม่พบการสนทนานี้ ลองเริ่มใหม่นะ",
    "kc_locked": "ต้องเรียนบทก่อนหน้าให้จบก่อนนะ",
    "account_suspended": "บัญชีถูกระงับชั่วคราว ติดต่อผู้ดูแลระบบ",
    "invalid_request": "คำขอไม่ถูกต้อง ลองใหม่นะ",
    "internal_error": "มีบางอย่างผิดพลาด ลองอีกครั้งในสักครู่",
}