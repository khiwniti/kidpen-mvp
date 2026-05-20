"""OpenTelemetry SDK initialization for Kidpen API."""

import logging
from typing import Optional

from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.asyncpg import AsyncPGInstrumentor
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor, ConsoleSpanExporter

logger = logging.getLogger(__name__)

# Service identification
SERVICE_NAME = "kidpen-api"
SERVICE_VERSION = "0.1.0"


def init_telemetry(
    service_name: str = SERVICE_NAME,
    service_version: str = SERVICE_VERSION,
    otlp_endpoint: Optional[str] = None,
    sample_rate: float = 1.0,
    console_export: bool = False,
) -> None:
    """Initialize OpenTelemetry SDK with auto-instrumentation.

    Args:
        service_name: Name of the service for tracing
        service_version: Version of the service
        otlp_endpoint: OTLP exporter endpoint (e.g., http://localhost:4317)
        sample_rate: Sampling rate (0.0 to 1.0)
        console_export: Enable console export for local debugging
    """
    # Create resource with service metadata
    resource = Resource.create({
        "service.name": service_name,
        "service.version": service_version,
        "deployment.environment": get_environment(),
    })

    # Create tracer provider
    provider = TracerProvider(resource=resource)

    # Add OTLP exporter if endpoint is provided
    if otlp_endpoint:
        try:
            otlp_exporter = OTLPSpanExporter(endpoint=otlp_endpoint, insecure=True)
            provider.add_span_processor(BatchSpanProcessor(otlp_exporter))
            logger.info(f"OTLP export configured: {otlp_endpoint}")
        except Exception as e:
            logger.warning(f"Failed to configure OTLP exporter: {e}")

    # Add console exporter for local debugging
    if console_export:
        provider.add_span_processor(BatchSpanProcessor(ConsoleSpanExporter()))

    # Set as global tracer provider
    trace.set_tracer_provider(provider)

    # Auto-instrument FastAPI
    FastAPIInstrumentor.instrument_app(app)

    # Auto-instrument HTTPX (for Supabase and other HTTP calls)
    HTTPXClientInstrumentor().instrument()

    # Auto-instrument asyncpg (for PostgreSQL)
    AsyncPGInstrumentor().instrument()

    logger.info(f"OpenTelemetry initialized for {service_name} v{service_version}")


def get_environment() -> str:
    """Determine deployment environment from environment variables."""
    import os
    env = os.getenv("ENVIRONMENT", "development").lower()
    if env in ("production", "prod"):
        return "production"
    if env in ("staging", "stage"):
        return "staging"
    return "development"


def get_tracer(name: str = SERVICE_NAME) -> trace.Tracer:
    """Get a tracer instance for manual instrumentation.

    Args:
        name: Name for the tracer (usually service name or module)

    Returns:
        Configured tracer instance
    """
    return trace.get_tracer(name)


def shutdown_telemetry() -> None:
    """Gracefully shutdown telemetry - call on application shutdown."""
    provider = trace.get_tracer_provider()
    if hasattr(provider, 'shutdown'):
        provider.shutdown()
    logger.info("OpenTelemetry shutdown complete")