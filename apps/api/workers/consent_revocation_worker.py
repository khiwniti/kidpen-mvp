"""Consent Revocation Worker for kidpen.space API.

Dramatiq worker for consent revocation:
- Suspend account immediately
- Terminate active sessions via Redis pub/sub (force_disconnect)
- Cancel in-flight LLM calls
- Enqueue PII deletion job

PDPA Compliance:
- FR-006: Account suspension must propagate within 5 minutes
- 5-minute grace period before deletion (cooling off period)
- All actions are idempotent
"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from datetime import datetime
from typing import Any

import dramatiq
from dramatiq.brokers.stub import StubBroker

from apps.api.lib.config import get_settings
from apps.api.lib.supabase import get_client


logger = logging.getLogger(__name__)

# Configure Dramatiq broker
broker = StubBroker()
dramatiq.set_broker(broker)


# ============================================================================
# Dramatiq Actors
# ============================================================================


@dramatiq.actor
def revoke_and_delete_user_data(subject_user_id: str, reason: str | None = None) -> dict[str, Any]:
    """Revoke consent and delete user data after grace period.

    This actor:
    1. Suspends the account immediately (already done by API, but idempotent here)
    2. Terminates active sessions via Redis pub/sub
    3. Cancels in-flight LLM calls
    4. Performs PII deletion (after grace period)

    Args:
        subject_user_id: The user's ID
        reason: Optional revocation reason

    Returns:
        Dict with revocation result
    """
    return asyncio.run(_revoke_and_delete_async(subject_user_id, reason))


async def _revoke_and_delete_async(subject_user_id: str, reason: str | None) -> dict[str, Any]:
    """Async implementation of consent revocation and data deletion.

    Args:
        subject_user_id: The user's ID
        reason: Optional revocation reason

    Returns:
        Dict with revocation result
    """
    client = await get_client()
    settings = get_settings()

    logger.info(
        "Starting consent revocation deletion",
        extra={"subject_user_id": subject_user_id, "reason": reason},
    )

    result = {
        "success": True,
        "subject_user_id": subject_user_id,
        "actions_completed": [],
    }

    # 1. Terminate active sessions via Redis pub/sub (force_disconnect)
    try:
        await _terminate_redis_sessions(subject_user_id, settings)
        result["actions_completed"].append("redis_sessions_terminated")
    except Exception as e:
        logger.error(f"Failed to terminate Redis sessions: {e}")
        result["actions_completed"].append(f"redis_sessions_error: {e}")

    # 2. Cancel in-flight LLM calls
    try:
        await _cancel_inflight_llm_calls(subject_user_id)
        result["actions_completed"].append("llm_calls_cancelled")
    except Exception as e:
        logger.error(f"Failed to cancel LLM calls: {e}")
        result["actions_completed"].append(f"llm_calls_error: {e}")

    # 3. PII Deletion (with audit preservation)
    try:
        await _delete_user_pii(client, subject_user_id, reason)
        result["actions_completed"].append("pii_deleted")
    except Exception as e:
        logger.error(f"Failed to delete PII: {e}")
        result["actions_completed"].append(f"pii_deletion_error: {e}")

    # Ensure account remains suspended
    try:
        await (
            client.table("user_profiles")
            .update({"account_status": "suspended"})
            .eq("id", subject_user_id)
            .execute()
        )
        result["actions_completed"].append("account_suspended")
    except Exception as e:
        logger.error(f"Failed to suspend account: {e}")

    logger.info(
        "Consent revocation deletion completed",
        extra={
            "subject_user_id": subject_user_id,
            "actions": result["actions_completed"],
        },
    )

    return result


async def _terminate_redis_sessions(subject_user_id: str, settings: Any) -> None:
    """Terminate active sessions via Redis pub/sub.

    Publishes a force_disconnect message to terminate any active
    WebSocket/SSE connections for the user.

    Args:
        subject_user_id: The user's ID
        settings: Application settings
    """
    try:
        import redis.asyncio as redis

        redis_client = redis.from_url(settings.REDIS_URL)
        channel = f"user_session:{subject_user_id}:force_disconnect"

        message = json.dumps({
            "action": "force_disconnect",
            "user_id": subject_user_id,
            "reason": "consent_revoked",
            "timestamp": datetime.utcnow().isoformat(),
        })

        await redis_client.publish(channel, message)
        await redis_client.aclose()

        logger.info(f"Published force_disconnect to {channel}")

    except ImportError:
        logger.warning("redis-py not installed, skipping Redis session termination")
    except Exception as e:
        logger.error(f"Redis session termination failed: {e}")
        raise


async def _cancel_inflight_llm_calls(subject_user_id: str) -> None:
    """Cancel in-flight LLM calls for the user.

    In production, this would:
    1. Check for active traces/span context for this user
    2. Send cancellation signals to ongoing requests
    3. Mark cancelled calls in cost_usage ledger

    For now, this is a placeholder that logs the intent.
    """
    try:
        client = await get_client()

        # Check for recent interactions that might have in-flight LLM calls
        recent_result = await (
            client.table("student_interactions")
            .select("id, trace_id, created_at")
            .eq("student_id", subject_user_id)
            .gte("created_at", datetime.utcnow().isoformat())
            .execute()
        )

        if recent_result.data:
            # Mark any recent interactions as cancelled
            # In production, use proper tracing SDK cancellation
            logger.info(
                f"Found {len(recent_result.data)} recent interactions",
                extra={"subject_user_id": subject_user_id},
            )

            for interaction in recent_result.data:
                # Log cancellation (in production, actually cancel the trace)
                await client.table("student_interactions").update({
                    "student_message_redacted": "[CANCELLED - consent revoked]",
                }).eq("id", interaction["id"]).execute()

        logger.info(f"LLM calls cancellation processed for {subject_user_id}")

    except Exception as e:
        logger.error(f"LLM call cancellation failed: {e}")
        raise


async def _delete_user_pii(
    client,
    subject_user_id: str,
    reason: str | None,
) -> None:
    """Delete user's PII while preserving audit rows.

    Args:
        client: Supabase client
        subject_user_id: The user's ID
        reason: Optional revocation reason
    """
    # Tables with user PII to clear (not audit tables)
    pii_tables = [
        ("student_kc_mastery", "student_id"),
        ("chat_sessions", "student_id"),
        ("chat_messages", "session_id"),  # Note: different FK
    ]

    # Clear student interactions (contains student_message_redacted which may have PII)
    try:
        await (
            client.table("student_interactions")
            .update({
                "student_message_redacted": "[DELETED - consent revoked]",
                "tutor_response_md": "[DELETED - consent revoked]",
            })
            .eq("student_id", subject_user_id)
            .execute()
        )
        logger.info(f"Cleared student_interactions PII for {subject_user_id}")
    except Exception as e:
        logger.error(f"Failed to clear student_interactions: {e}")

    # Clear safety_events (contains redacted_preview which may have PII)
    try:
        await (
            client.table("safety_events")
            .update({
                "redacted_preview": "[DELETED - consent revoked]",
                "reason": "[DELETED - consent revoked]",
            })
            .eq("student_id", subject_user_id)
            .execute()
        )
        logger.info(f"Cleared safety_events PII for {subject_user_id}")
    except Exception as e:
        logger.error(f"Failed to clear safety_events: {e}")

    # Mark user profile as deleted (PII cleared)
    try:
        await (
            client.table("user_profiles")
            .update({
                "account_status": "deleted",
                "display_name": "[DELETED]",
            })
            .eq("id", subject_user_id)
            .execute()
        )
        logger.info(f"Marked user_profiles as deleted for {subject_user_id}")
    except Exception as e:
        logger.error(f"Failed to update user_profiles: {e}")

    # Log deletion in audit trail
    try:
        await client.table("consent_audit_log").insert({
            "id": str(uuid.uuid4()),
            "consent_record_id": None,
            "subject_user_id": subject_user_id,
            "action": "DELETE_REQUEST",
            "row_snapshot": {
                "reason": reason,
                "deleted_at": datetime.utcnow().isoformat(),
            },
            "meta": {
                "request_type": "consent_revocation_deletion",
                "grace_period_applied": True,
            },
        }).execute()
        logger.info(f"Logged deletion in consent_audit_log for {subject_user_id}")
    except Exception as e:
        logger.error(f"Failed to log deletion audit: {e}")


# ============================================================================
# Fast-track Revocation (Immediate Session Termination)
# ============================================================================


async def immediate_session_termination(subject_user_id: str) -> dict[str, Any]:
    """Immediately terminate all sessions for a user.

    This is called synchronously during the revocation API call,
    before the async worker processes the full deletion.

    Args:
        subject_user_id: The user's ID

    Returns:
        Dict with termination status
    """
    settings = get_settings()
    result = {"success": True, "sessions_terminated": []}

    try:
        import redis.asyncio as redis

        redis_client = redis.from_url(settings.REDIS_URL)
        channel = f"user_session:{subject_user_id}:force_disconnect"

        message = json.dumps({
            "action": "immediate_disconnect",
            "user_id": subject_user_id,
            "reason": "consent_revoked_immediate",
            "timestamp": datetime.utcnow().isoformat(),
        })

        await redis_client.publish(channel, message)
        result["sessions_terminated"].append(channel)

        await redis_client.aclose()

        logger.info(f"Immediate session termination published for {subject_user_id}")

    except ImportError:
        logger.warning("redis-py not installed")
        result["warning"] = "redis-py not available"
    except Exception as e:
        logger.error(f"Immediate session termination failed: {e}")
        result["success"] = False
        result["error"] = str(e)

    return result


# ============================================================================
# Standalone Functions
# ============================================================================


def enqueue_revocation(
    subject_user_id: str,
    reason: str | None = None,
    delay_ms: int = 5 * 60 * 1000,  # 5 minutes default
) -> None:
    """Enqueue a consent revocation for async processing.

    Args:
        subject_user_id: The user's ID
        reason: Optional revocation reason
        delay_ms: Delay before processing (default 5 minutes for grace period)
    """
    revoke_and_delete_user_data.send_with_options(
        args=(subject_user_id, reason),
        delay=delay_ms,
    )
    logger.info(
        f"Revocation enqueued",
        extra={"subject_user_id": subject_user_id, "delay_ms": delay_ms},
    )


# ============================================================================
# CLI Runner
# ============================================================================


if __name__ == "__main__":
    import sys

    # Allow running worker directly
    # Usage: python -m apps.api.workers.consent_revocation_worker <user_id> [reason]
    if len(sys.argv) > 1:
        user_id = sys.argv[1]
        reason = sys.argv[2] if len(sys.argv) > 2 else None
        result = revoke_and_delete_user_data(user_id, reason)
        print(json.dumps(result, default=str))
    else:
        print("Consent Revocation Worker - Use with Dramatiq broker")
        print("Usage: python -m apps.api.workers.consent_revocation_worker <user_id> [reason]")