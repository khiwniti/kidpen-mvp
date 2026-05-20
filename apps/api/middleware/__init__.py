"""Middleware package for kidpen.space API."""

from apps.api.middleware.auth import (
    AuthUser,
    AuthError,
    ServiceRoleUser,
    CurrentUser,
    OptionalUser,
    ServiceRole,
    CurrentUserOrServiceRole,
    DbClient,
    get_current_user,
    get_optional_user,
    get_service_role_user,
    get_current_user_or_service_role,
    get_supabase_client,
)

__all__ = [
    "AuthUser",
    "AuthError",
    "ServiceRoleUser",
    "CurrentUser",
    "OptionalUser",
    "ServiceRole",
    "CurrentUserOrServiceRole",
    "DbClient",
    "get_current_user",
    "get_optional_user",
    "get_service_role_user",
    "get_current_user_or_service_role",
    "get_supabase_client",
]