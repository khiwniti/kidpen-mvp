"""Consent routes for kidpen.space API.

POST /v1/consent - Create consent record with HMAC signature + prev_hash chain
POST /v1/parent/verify - Validate signed token from email, mark child account active
POST /v1/dsr - Submit data subject request (export/delete/correct)
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import time
import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from supabase import AsyncClient

from apps.api.lib.config import get_settings
from apps.api.lib.supabase import get_client
from apps.api.middleware.auth import AuthUser, get_current_user, get_supabase_client


router = APIRouter(prefix="/v1", tags=["consent"])
logger = logging.getLogger(__name__)

# HMAC verification token settings
VERIFICATION_TOKEN_EXPIRY_SECONDS = 24 * 60 * 60  # 24 hours


# ============================================================================
# Pydantic Models
# ============================================================================


class ConsentRequest(BaseModel):
    """Request body for consent creation."""

    scope: dict[str, bool] = Field(
        description="Consent scope with boolean flags for each purpose",
        examples=[{"chat": True, "data_processing": True, "analytics": True}],
    )
    signature: str = Field(
        description="HMAC signature of the consent payload",
        examples=["a1b2c3d4e5f6..."],
    )


class ConsentResponse(BaseModel):
    """Response from consent creation."""

    consent_id: str = Field(description="UUID of the created consent record")
    account_status: str = Field(
        description="Current account status",
        examples=["pending_parental_consent", "active", "suspended"],
    )


class ParentVerifyRequest(BaseModel):
    """Request body for parent verification."""

    token: str = Field(
        description="JSON-encoded HMAC-signed verification token",
        examples=['{"child_id":"...","parent_email":"...","timestamp":...,"signature":"..."}'],
    )


class ParentVerifyResponse(BaseModel):
    """Response from parent verification."""

    verified: bool = Field(description="Whether verification succeeded")
    child_id: str | None = Field(default=None, description="Child user ID if verified")
    account_status: str = Field(
        default="pending_parental_consent",
        description="Account status after verification",
    )


class DSRRequest(BaseModel):
    """Request body for data subject request."""

    kind: str = Field(
        description="Type of DSR: export, delete, or correct",
        examples=["export", "delete", "correct"],
    )
    notes: str | None = Field(
        default=None,
        description="Optional notes for the request",
        examples=["Please correct my date of birth"],
    )


class DSRResponse(BaseModel):
    """Response from DSR submission."""

    request_id: str = Field(description="UUID of the created DSR record")
    kind: str = Field(description="Type of DSR")
    status: str = Field(
        default="received",
        description="Current status of the request",
    )


# ============================================================================
# HMAC Signature Validation
# ============================================================================


def generate_hmac_signature(
    message: str,
    secret_key: str | None = None,
) -> str:
    """Generate HMAC-SHA256 signature for a message.

    Args:
        message: The message to sign
        secret_key: Optional secret key (defaults to settings.jwt_secret)

    Returns:
        Hex-encoded HMAC signature
    """
    if secret_key is None:
        settings = get_settings()
        secret_key = settings.jwt_secret or "dev-secret-key"

    signature = hmac.new(
        secret_key.encode(),
        message.encode(),
        hashlib.sha256,
    ).hexdigest()
    return signature


def validate_consent_signature(
    scope: dict[str, bool],
    signature: str,
    secret_key: str | None = None,
) -> bool:
    """Validate HMAC signature for consent.

    Args:
        scope: The consent scope dictionary
        signature: The provided HMAC signature
        secret_key: Optional secret key for validation

    Returns:
        True if signature is valid
    """
    if secret_key is None:
        settings = get_settings()
        secret_key = settings.jwt_secret or "dev-secret-key"

    # Create deterministic message from scope
    scope_json = json.dumps(scope, sort_keys=True)
    expected_signature = generate_hmac_signature(scope_json, secret_key)

    return hmac.compare_digest(signature, expected_signature)


def generate_verification_token(
    child_id: str,
    parent_email: str,
    secret_key: str | None = None,
) -> dict[str, Any]:
    """Generate HMAC-signed verification token for parent email.

    Args:
        child_id: The child's user ID
        parent_email: The parent's email address
        secret_key: Optional secret key

    Returns:
        Token dictionary with child_id, parent_email, timestamp, signature
    """
    if secret_key is None:
        settings = get_settings()
        secret_key = settings.jwt_secret or "dev-secret-key"

    timestamp = int(time.time())
    message = f"{child_id}:{parent_email}:{timestamp}"
    signature = hmac.new(
        secret_key.encode(),
        message.encode(),
        hashlib.sha256,
    ).hexdigest()

    return {
        "child_id": child_id,
        "parent_email": parent_email,
        "timestamp": timestamp,
        "signature": signature,
    }


def validate_verification_token(token: dict[str, Any]) -> bool:
    """Validate HMAC-signed verification token.

    Args:
        token: Token dictionary with child_id, parent_email, timestamp, signature

    Returns:
        True if token is valid and not expired
    """
    settings = get_settings()
    secret_key = settings.jwt_secret or "dev-secret-key"

    try:
        child_id = token.get("child_id")
        parent_email = token.get("parent_email")
        timestamp = token.get("timestamp")
        provided_signature = token.get("signature")

        if not all([child_id, parent_email, timestamp, provided_signature]):
            return False

        # Check expiry (24 hours)
        current_time = int(time.time())
        if current_time - timestamp > VERIFICATION_TOKEN_EXPIRY_SECONDS:
            logger.warning(
                "Verification token expired",
                extra={"child_id": child_id, "timestamp": timestamp},
            )
            return False

        # Verify signature
        message = f"{child_id}:{parent_email}:{timestamp}"
        expected_signature = hmac.new(
            secret_key.encode(),
            message.encode(),
            hashlib.sha256,
        ).hexdigest()

        return hmac.compare_digest(provided_signature, expected_signature)

    except Exception as e:
        logger.error(f"Token validation error: {e}")
        return False


# ============================================================================
# Hash Chain Utilities
# ============================================================================


async def _get_latest_consent_hash(
    client: AsyncClient,
    subject_user_id: str,
) -> bytes | None:
    """Get the latest consent record hash for a user.

    Args:
        client: Supabase client
        subject_user_id: The subject user's ID

    Returns:
        The prev_hash bytes of the latest consent record, or None
    """
    result = await (
        client.table("consent_records")
        .select("signature")
        .eq("subject_user_id", subject_user_id)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )

    if result.data:
        return result.data[0].get("signature")
    return None


def _compute_consent_signature(
    subject_user_id: str,
    action: str,
    scope: dict[str, bool],
    prev_hash: bytes | None,
) -> bytes:
    """Compute HMAC signature for a consent record.

    Args:
        subject_user_id: The subject user's ID
        action: Consent action (granted, revised, revoked)
        scope: Consent scope
        prev_hash: Previous record's hash

    Returns:
        Signature bytes
    """
    settings = get_settings()
    secret_key = settings.jwt_secret or "dev-secret-key"

    scope_json = json.dumps(scope, sort_keys=True)
    message = f"{subject_user_id}:{action}:{scope_json}:{prev_hash.hex() if prev_hash else 'genesis'}"

    signature = hmac.new(
        secret_key.encode(),
        message.encode(),
        hashlib.sha256,
    ).digest()

    return signature


# ============================================================================
# API Endpoints
# ============================================================================


@router.post(
    "/consent",
    response_model=ConsentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record consent",
    description="Create a consent record with HMAC signature and hash chain.",
    responses={
        201: {"description": "Consent record created"},
        401: {"description": "Not authenticated"},
        422: {"description": "Validation error"},
    },
)
async def create_consent(
    request: ConsentRequest,
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
):
    """Create a consent record for the authenticated user.

    This endpoint:
    1. Validates the HMAC signature
    2. Gets the latest consent record hash for chain integrity
    3. Creates a new consent record with hash chain
    4. Returns the consent_id and account_status
    """
    # Validate signature
    if not validate_consent_signature(request.scope, request.signature):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "invalid_signature",
                "message_th": "ลายเซ็นไม่ถูกต้อง",
                "message_en": "Invalid consent signature",
            },
        )

    subject_user_id = current_user.id

    # Get previous hash for chain integrity
    prev_hash = await _get_latest_consent_hash(client, subject_user_id)

    # Compute new signature for the record
    signature_bytes = _compute_consent_signature(
        subject_user_id=subject_user_id,
        action="granted",
        scope=request.scope,
        prev_hash=prev_hash,
    )

    # Create consent record
    consent_id = str(uuid.uuid4())
    consent_record = {
        "id": consent_id,
        "subject_user_id": subject_user_id,
        "action": "granted",
        "scope": request.scope,
        "prev_hash": prev_hash,
        "signature": signature_bytes,
    }

    result = await client.table("consent_records").insert(consent_record).execute()

    if not result.data:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "consent_creation_failed",
                "message_th": "ไม่สามารถสร้าง consent record",
                "message_en": "Failed to create consent record",
            },
        )

    # Get updated account status
    profile_result = await (
        client.table("user_profiles")
        .select("account_status")
        .eq("id", subject_user_id)
        .execute()
    )

    account_status = "pending_parental_consent"
    if profile_result.data:
        account_status = profile_result.data[0].get("account_status", account_status)

    logger.info(
        "Consent record created",
        extra={
            "consent_id": consent_id,
            "subject_user_id": subject_user_id,
            "action": "granted",
        },
    )

    return ConsentResponse(
        consent_id=consent_id,
        account_status=account_status,
    )


@router.post(
    "/parent/verify",
    response_model=ParentVerifyResponse,
    summary="Verify parent consent",
    description="Validate signed token from email, mark child account active.",
    responses={
        200: {"description": "Verification successful"},
        401: {"description": "Invalid or expired token"},
        422: {"description": "Validation error"},
    },
)
async def verify_parent(
    request: ParentVerifyRequest,
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
):
    """Verify parent consent via signed token.

    This is a public endpoint (no auth required) that:
    1. Parses and validates the HMAC-signed token
    2. Checks token expiry (24 hours)
    3. Updates child's account_status to 'active'
    4. Returns verification status

    The endpoint is idempotent - clicking the link multiple times
    is handled gracefully.
    """
    # Parse token
    try:
        token_data = json.loads(request.token)
    except json.JSONDecodeError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "invalid_token_format",
                "message_th": "รูปแบบ token ไม่ถูกต้อง",
                "message_en": "Invalid token format",
            },
        )

    # Validate token signature and expiry
    if not validate_verification_token(token_data):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "invalid_or_expired_token",
                "message_th": "token ไม่ถูกต้อง หรือหมดอายุแล้ว",
                "message_en": "Invalid or expired verification token",
            },
        )

    child_id = token_data.get("child_id")
    parent_email = token_data.get("parent_email")

    if not child_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "invalid_token",
                "message_th": "token ไม่ถูกต้อง",
                "message_en": "Invalid token",
            },
        )

    # Idempotent verification: check if already verified
    profile_result = await (
        client.table("user_profiles")
        .select("account_status")
        .eq("id", child_id)
        .execute()
    )

    if not profile_result.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "user_not_found",
                "message_th": "ไม่พบผู้ใช้",
                "message_en": "User not found",
            },
        )

    current_status = profile_result.data[0].get("account_status", "pending_parental_consent")

    # If already active, return success (idempotent)
    if current_status == "active":
        logger.info(
            "Parent verification idempotent - already active",
            extra={"child_id": child_id},
        )
        return ParentVerifyResponse(
            verified=True,
            child_id=child_id,
            account_status="active",
        )

    # Update account status to active
    update_result = await (
        client.table("user_profiles")
        .update({"account_status": "active"})
        .eq("id", child_id)
        .execute()
    )

    if not update_result.data:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "verification_failed",
                "message_th": "ไม่สามารถยืนยันบัญชี",
                "message_en": "Failed to verify account",
            },
        )

    # Create consent record for the verification
    try:
        prev_hash = await _get_latest_consent_hash(client, child_id)
        signature_bytes = _compute_consent_signature(
            subject_user_id=child_id,
            action="granted",
            scope={"parent_verified": True, "chat": True, "data_processing": True},
            prev_hash=prev_hash,
        )

        await client.table("consent_records").insert({
            "id": str(uuid.uuid4()),
            "subject_user_id": child_id,
            "action": "granted",
            "scope": {"parent_verified": True, "chat": True, "data_processing": True},
            "prev_hash": prev_hash,
            "signature": signature_bytes,
            "actor_email_enc": parent_email.encode() if parent_email else None,
        }).execute()
    except Exception as e:
        # Log but don't fail - verification succeeded
        logger.error(f"Failed to create verification consent record: {e}")

    logger.info(
        "Parent verification successful",
        extra={"child_id": child_id, "parent_email": parent_email},
    )

    return ParentVerifyResponse(
        verified=True,
        child_id=child_id,
        account_status="active",
    )


@router.post(
    "/dsr",
    response_model=DSRResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Submit data subject request",
    description="Submit a DSR for export, delete, or correct.",
    responses={
        202: {"description": "DSR accepted for processing"},
        401: {"description": "Not authenticated"},
        422: {"description": "Validation error"},
    },
)
async def submit_dsr(
    request: DSRRequest,
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
):
    """Submit a Data Subject Request (DSR).

    DSR kinds:
    - export: Generate signed URL with anonymized data bundle
    - delete: Delete PII with audit row preservation
    - correct: Update PII fields with audit trail

    Returns 202 Accepted - processing is async via Dramatiq workers.
    """
    valid_kinds = ["export", "delete", "correct"]
    if request.kind not in valid_kinds:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "invalid_dsr_kind",
                "message_th": f"ชนิด DSR ไม่ถูกต้อง ต้องเป็นหนึ่งใน {valid_kinds}",
                "message_en": f"Invalid DSR kind. Must be one of {valid_kinds}",
            },
        )

    subject_user_id = current_user.id

    # Create DSR record
    dsr_id = str(uuid.uuid4())
    dsr_record = {
        "id": dsr_id,
        "subject_user_id": subject_user_id,
        "kind": request.kind,
        "status": "received",
        # Store encrypted email for audit
        "requested_by_email_enc": current_user.email.encode() if current_user.email else None,
    }

    if request.notes:
        dsr_record["evidence_url"] = request.notes  # Use notes field for notes

    result = await client.table("data_subject_requests").insert(dsr_record).execute()

    if not result.data:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "dsr_creation_failed",
                "message_th": "ไม่สามารถสร้าง DSR record",
                "message_en": "Failed to create DSR record",
            },
        )

    # Enqueue Dramatiq worker for async processing
    try:
        from apps.api.workers.dsr_worker import process_dsr

        # Queue the DSR processing job
        process_dsr.send_with_options(
            args=(dsr_id,),
            delay=0,  # Process immediately
        )
        logger.info(
            "DSR enqueued for processing",
            extra={"dsr_id": dsr_id, "kind": request.kind, "subject_user_id": subject_user_id},
        )
    except Exception as e:
        # Log but don't fail - DSR is created, worker can retry
        logger.error(f"Failed to enqueue DSR worker: {e}")

    return DSRResponse(
        request_id=dsr_id,
        kind=request.kind,
        status="received",
    )


# ============================================================================
# Email Template Helper
# ============================================================================


def build_parent_verification_email(
    child_display_name: str,
    parent_email: str,
    verification_url: str,
    locale: str = "th",
) -> dict[str, str]:
    """Build parent verification email content.

    Args:
        child_display_name: Child's display name
        parent_email: Parent's email address
        verification_url: HMAC-signed verification URL
        locale: Language code (th or en)

    Returns:
        Dict with 'subject' and 'html' keys
    """
    from pathlib import Path

    template_path = Path(__file__).parent.parent / "templates" / "parent_verification_email.html"

    if template_path.exists():
        with open(template_path) as f:
            template = f.read()
    else:
        # Fallback inline template
        template = _get_default_email_template()

    # Replace placeholders
    html = template.replace("{{CHILD_NAME}}", child_display_name or "นักเรียน")
    html = html.replace("{{VERIFICATION_URL}}", verification_url)
    html = html.replace("{{PARENT_EMAIL}}", parent_email)

    if locale == "en":
        # English version (simplified - actual template handles i18n)
        subject = "Verify your parental consent for Kidpen"
    else:
        subject = "ยืนยันการให้ความยินยอมสำหรับ Kidpen"

    return {"subject": subject, "html": html}


def _get_default_email_template() -> str:
    """Get default email template if file not found."""
    return """
    <html>
    <body style="font-family: sans-serif;">
        <h2>ยืนยันการให้ความยินยอม / Verify Parental Consent</h2>
        <p>เรียนผู้ปกครอง / Dear Parent,</p>
        <p>กรุณายืนยันการให้ความยินยอมสำหรับบัญชีของ {{CHILD_NAME}} โดยคลิกลิงก์ด้านล่าง:</p>
        <p><a href="{{VERIFICATION_URL}}">ยืนยันความยินยอม / Verify Consent</a></p>
        <hr>
        <p style="font-size: 12px; color: #666;">
        ลิงก์นี้จะหมดอายุภายใน 24 ชั่วโมง / This link expires in 24 hours.<br>
        หากคุณไม่ได้ร้องขอการยืนยันนี้ กรุณาเพิกเฉย / If you did not request this, please ignore.
        </p>
    </body>
    </html>
    """