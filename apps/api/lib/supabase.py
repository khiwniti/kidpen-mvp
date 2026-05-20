"""Supabase client for kidpen.space API."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from supabase import AsyncClient, create_client
from supabase.client import ClientOptions

from apps.api.lib.config import get_settings


_settings = None
_client: AsyncClient | None = None

# Connection pool settings
POOL_SIZE = 10
POOL_TIMEOUT = 30
POOL_RECYCLE = 900  # 15 minutes


async def get_client() -> AsyncClient:
    """Get or create the Supabase async client with connection pooling."""
    global _client
    if _client is None:
        settings = get_settings()
        _client = create_client(
            supabase_url=settings.SUPABASE_URL,
            options=ClientOptions(
                headers={"apikey": settings.SUPABASE_ANON_KEY},
                # Connection pool configuration via postgresql_connect_timeout
                postgresql_connect_timeout=POOL_TIMEOUT,
            ),
        )
    return _client


@asynccontextmanager
async def get_db() -> AsyncGenerator[AsyncClient, None]:
    """Context manager for database access with connection pooling."""
    client = await get_client()
    try:
        yield client
    finally:
        # Connection is returned to pool automatically
        pass


async def close_client() -> None:
    """Close the Supabase client."""
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


async def health_check() -> dict[str, str | bool]:
    """
    Health check for Supabase database connection.

    Returns:
        Dictionary with status and details.
    """
    try:
        client = await get_client()
        # Execute a simple query to verify connection
        response = await client.from_("users").select("id").limit(1).execute()
        return {
            "status": "healthy",
            "connected": True,
            "error": None,
        }
    except Exception as e:
        return {
            "status": "unhealthy",
            "connected": False,
            "error": str(e),
        }