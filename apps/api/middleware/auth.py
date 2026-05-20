"""JWT authentication middleware for kidpen.space API."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from supabase import Client, create_client
from supabase.lib.client_options import ClientOptions
from typing import Optional
import httpx

# Type alias for async client usage
AsyncClient = Client  # Compatibility shim - supabase-py 2.x uses sync client

from apps.api.lib.config import get_settings


security = HTTPBearer(auto_error=True)


class AuthUser(BaseModel):
    """Authenticated user from JWT token."""

    id: str
    role: str
    email: str | None = None
    display_name: str | None = None
    locale: str = "th"
    grade_level: int | None = None
    account_status: str = "active"


class AuthError(HTTPException):
    """Authentication error."""

    def __init__(self, detail: str, code: str = "unauthorized"):
        super().__init__(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": code, "message_th": detail, "message_en": detail},
        )


class ServiceRoleUser(AuthUser):
    """Service role user for admin operations."""

    def __init__(self):
        super().__init__(
            id="service_role",
            role="service_role",
            email=None,
            display_name="Service Role",
            locale="th",
            grade_level=None,
            account_status="active",
        )


async def _verify_jwt(token: str, supabase_url: str, supabase_anon_key: str) -> AuthUser:
    """Verify a Supabase JWT and extract user info."""
    import jwt  # type: ignore[import]

    try:
        # Decode without verification first to get the header
        unverified = jwt.decode(token, options={"verify_signature": False})
        kid = unverified.get("kid")

        # Use Supabase's JWT verification
        # The anon key is used to verify tokens
        payload = jwt.decode(
            token,
            supabase_anon_key,
            audience="authenticated",
            algorithms=["HS256"],
        )

        user_id = payload.get("sub")
        if not user_id:
            raise AuthError("Invalid token: missing subject")

        return AuthUser(
            id=user_id,
            role=payload.get("role", "student"),
            email=payload.get("email"),
            display_name=payload.get("user_metadata", {}).get("display_name"),
            locale=payload.get("user_metadata", {}).get("locale", "th"),
            grade_level=payload.get("user_metadata", {}).get("grade_level"),
            account_status=payload.get("account_status", "active"),
        )

    except jwt.ExpiredSignatureError:
        raise AuthError("Token has expired", "token_expired")
    except jwt.InvalidTokenError as e:
        raise AuthError(f"Invalid token: {e}", "token_invalid")


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(security)],
) -> AuthUser:
    """Get the current authenticated user from the JWT token."""
    settings = get_settings()
    return await _verify_jwt(
        credentials.credentials,
        settings.SUPABASE_URL,
        settings.SUPABASE_ANON_KEY,
    )


async def get_optional_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))],
) -> AuthUser | None:
    """Get the current user if authenticated, None otherwise."""
    if credentials is None:
        return None
    settings = get_settings()
    try:
        return await _verify_jwt(
            credentials.credentials,
            settings.SUPABASE_URL,
            settings.SUPABASE_ANON_KEY,
        )
    except AuthError:
        return None


async def get_service_role_user(request: Request) -> AuthUser | None:
    """
    Get service role user if the request has a valid service role key.

    This is used for admin operations that bypass normal authentication.
    Checks for SUPABASE_SERVICE_ROLE_KEY in the Authorization header.
    """
    auth_header = request.headers.get("Authorization")
    if not auth_header:
        return None

    # Check if it's a Bearer token
    parts = auth_header.split(" ")
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None

    token = parts[1]
    settings = get_settings()

    # Verify it's the service role key
    if token == settings.SUPABASE_SERVICE_ROLE_KEY:
        return ServiceRoleUser()

    return None


async def get_current_user_or_service_role(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(security)],
) -> AuthUser:
    """
    Get the current authenticated user, or allow service role bypass.

    This endpoint allows either:
    1. A valid user JWT token
    2. A request with the service role key for admin operations

    Returns:
        AuthUser (either regular user or service role)
    """
    # First check for service role bypass
    service_user = await get_service_role_user(request)
    if service_user is not None:
        return service_user

    # Otherwise verify as normal user
    settings = get_settings()
    return await _verify_jwt(
        credentials.credentials,
        settings.SUPABASE_URL,
        settings.SUPABASE_ANON_KEY,
    )


async def get_supabase_client(
    user: AuthUser = Depends(get_current_user),
) -> AsyncClient:
    """Get an authenticated Supabase client for the current request."""
    from apps.api.lib.supabase import get_client

    client = await get_client()

    # For service role users, we might want to use a different client
    # with the service role key for admin operations
    if isinstance(user, ServiceRoleUser):
        settings = get_settings()
        # Create a client with service role key
        service_client = create_client(
            supabase_url=settings.SUPABASE_URL,
            options=ClientOptions(
                headers={"apikey": settings.SUPABASE_SERVICE_ROLE_KEY},
            ),
        )
        return service_client

    return client


# Type aliases for dependency injection
CurrentUser = Annotated[AuthUser, Depends(get_current_user)]
OptionalUser = Annotated[AuthUser | None, Depends(get_optional_user)]
ServiceRole = Annotated[AuthUser | None, Depends(get_service_role_user)]
CurrentUserOrServiceRole = Annotated[AuthUser, Depends(get_current_user_or_service_role)]
DbClient = Annotated[AsyncClient, Depends(get_supabase_client)]