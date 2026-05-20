"""Library package for kidpen.space API."""

from apps.api.lib.config import get_settings
from apps.api.lib.supabase import get_client, get_db, close_client, health_check
from apps.api.lib.sse import (
    SSEFormatter,
    FrameType,
    sse_stream,
    sse_stream_with_keepalive,
    sse_pubsub_stream,
    publish_sse_event,
    THAI_ERROR_MESSAGES,
)

__all__ = [
    "get_settings",
    "get_client",
    "get_db",
    "close_client",
    "health_check",
    "SSEFormatter",
    "FrameType",
    "sse_stream",
    "sse_stream_with_keepalive",
    "sse_pubsub_stream",
    "publish_sse_event",
    "THAI_ERROR_MESSAGES",
]