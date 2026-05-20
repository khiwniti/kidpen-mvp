"""Authentication routes for kidpen.space API.

GET /v1/auth/me - Returns the current user's profile.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from apps.api.middleware.auth import AuthUser, get_current_user


router = APIRouter(prefix="/v1/auth", tags=["auth"])


class UserProfile(BaseModel):
    """User profile response shape."""

    id: str = Field(description="User UUID")
    role: str = Field(description="User role: student, teacher, admin, or parent")
    display_name: str | None = Field(default=None, description="Display name")
    locale: str = Field(default="th", description="Locale code: th or en")
    grade_level: int | None = Field(default=None, description="Grade level (7-12 for students)")
    account_status: str = Field(
        default="active",
        description="Account status: pending_parental_consent, active, suspended, or deleted",
    )

    model_config = {
        "json_schema_extra": {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "role": "student",
                "display_name": "ปิ่น มัธยม",
                "locale": "th",
                "grade_level": 8,
                "account_status": "active",
            }
        }
    }


class AuthErrorDetail(BaseModel):
    """Error detail structure for Thai/English messages."""

    code: str
    message_th: str
    message_en: str | None = None


class AuthErrorResponse(BaseModel):
    """Error response for authentication failures."""

    code: str
    message_th: str
    message_en: str | None = None


@router.get(
    "/me",
    response_model=UserProfile,
    summary="Get current user profile",
    description="Returns the profile of the currently authenticated user based on their JWT token.",
    responses={
        200: {"description": "User profile returned successfully"},
        401: {
            "description": "Not authenticated",
            "model": AuthErrorResponse,
        },
    },
)
async def get_me(
    current_user: AuthUser = Depends(get_current_user),
) -> UserProfile:
    """Get the current authenticated user's profile.

    This endpoint verifies the Supabase JWT from the Authorization header
    and returns the user's profile information.

    Returns:
        UserProfile: The authenticated user's profile

    Raises:
        HTTPException 401: If the token is invalid or missing
    """
    return UserProfile(
        id=current_user.id,
        role=current_user.role,
        display_name=current_user.display_name,
        locale=current_user.locale,
        grade_level=current_user.grade_level,
        account_status=current_user.account_status,
    )


@router.get(
    "/me/full",
    response_model=dict,
    summary="Get current user profile with full details",
    description="Returns the full user profile from the database including metadata.",
    responses={
        200: {"description": "Full user profile returned"},
        401: {"description": "Not authenticated", "model": AuthErrorResponse},
    },
)
async def get_me_full(
    current_user: AuthUser = Depends(get_current_user),
):
    """Get the current user's full profile from the database.

    This fetches additional profile data from the user_profiles table
    including parental consent status and school affiliation.
    """
    from apps.api.lib.supabase import get_db

    async with get_db() as client:
        result = await client.table("user_profiles").select("*").eq("id", current_user.id).execute()

        if not result.data:
            # Profile might not exist yet in user_profiles (just in auth.users)
            return {
                "id": current_user.id,
                "role": current_user.role,
                "email": current_user.email,
                "display_name": current_user.display_name,
                "locale": current_user.locale,
                "grade_level": current_user.grade_level,
                "account_status": current_user.account_status,
                "profile_complete": False,
            }

        return {
            **result.data[0],
            "profile_complete": True,
        }