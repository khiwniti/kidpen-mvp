"""Application configuration from environment variables."""

from __future__ import annotations

import os
from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    # Supabase
    SUPABASE_URL: str = Field(default="", description="Supabase project URL")
    SUPABASE_ANON_KEY: str = Field(default="", description="Supabase anon key")
    SUPABASE_SERVICE_ROLE_KEY: str = Field(default="", description="Supabase service role key")

    # LLM API Keys
    QWEN3_API_KEY: str = Field(default="", description="Qwen3 API key")
    GEMINI_API_KEY: str = Field(default="", description="Gemini API key")
    OPENAI_API_KEY: str = Field(default="", description="OpenAI API key (moderation only)")

    # LiteLLM
    LITELLM_GATEWAY_URL: str | None = Field(default=None, description="LiteLLM gateway URL")

    # Age & Safety
    MINOR_AGE_THRESHOLD: int = Field(default=13, description="Age below which parental consent is required")

    # Cost Caps
    COST_CAP_DAILY_USD: float = Field(default=0.20, description="Per-student daily cost cap in USD")
    COST_CAP_DAILY_ORG_USD: float = Field(default=20.0, description="Per-organization daily cost cap in USD")

    # Observability
    SENTRY_DSN: str | None = Field(default=None, description="Sentry DSN")
    OTEL_EXPORTER_OTLP_ENDPOINT: str | None = Field(default=None, description="OTLP exporter endpoint")

    # Infrastructure
    REDIS_URL: str = Field(default="redis://localhost:6379", description="Redis connection string")
    DAYTONA_URL: str = Field(default="http://localhost:12345", description="Daytona server URL")

    # BKT Model Parameters
    PYBKT_PARAMS_DEFAULT_JSON: str = Field(
        default='{"prior": 0.5, "learn": 0.1, "slip": 0.1, "guess": 0.25}',
        description="Default BKT parameters as JSON string",
    )

    @property
    def supabase_anon_key(self) -> str:
        return self.SUPABASE_ANON_KEY

    @property
    def supabase_service_role_key(self) -> str:
        return self.SUPABASE_SERVICE_ROLE_KEY


@lru_cache
def get_settings() -> Settings:
    """Get cached application settings."""
    return Settings()