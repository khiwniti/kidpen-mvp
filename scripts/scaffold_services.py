#!/usr/bin/env python3
"""Setup script to scaffold all Python services for kidpen.space MVP."""

import os
import sys
from pathlib import Path

SERVICES = [
    "math-validator",
    "ipst-curriculum",
    "pybkt-mastery",
    "thai-nlp",
    "lesson-gen",
    "safety-mod",
    "rag-curriculum",
    "code-runner",
    "analytics",
]

SERVICE_DEPS = {
    "math-validator": ["sympy", "pydantic"],
    "ipst-curriculum": ["asyncpg", "pydantic"],
    "pybkt-mastery": ["pybkt", "redis", "pydantic"],
    "thai-nlp": ["pythainlp", "pydantic"],
    "lesson-gen": ["jinja2", "sympy", "pydantic"],
    "safety-mod": [
        "openai",
        "pydantic",
        "regex",
    ],
    "rag-curriculum": ["pgvector", "asyncpg", "sentence-transformers", "pydantic"],
    "code-runner": ["daytona-sdk", "pydantic"],
    "analytics": ["asyncpg", "pydantic"],
}


def create_service_scaffold(service_name: str):
    """Create scaffold files for a service."""
    service_path = Path(f"services/{service_name}")
    service_path.mkdir(exist_ok=True)

    # Create server.py
    server_py = service_path / "server.py"
    if not server_py.exists():
        server_py.write_text(f'''#!/usr/bin/env python3
"""{service_name} MCP server."""

import asyncio
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("{service_name}")


@mcp.tool()
async def health() -> dict:
    """Health check endpoint."""
    return {{"status": "healthy", "service": "{service_name}"}}


if __name__ == "__main__":
    mcp.run()
''')

    # Create pyproject.toml
    pyproject = service_path / "pyproject.toml"
    if not pyproject.exists():
        deps = SERVICE_DEPS.get(service_name, [])
        deps_str = '\n    '.join(deps)
        pyproject.write_text(f'''[project]
name = "{service_name.replace("-", "-")}"
version = "0.1.0"
description = "MCP server for {service_name}"
requires-python = ">=3.11"
dependencies = [
    "mcp[cli]",
    "pydantic>=2.0",
    {f'"{deps_str}",' if deps_str else ''}
]

[tool.uv]
dev-dependencies = [
    "pytest>=8.0",
    "pytest-asyncio>=0.23",
    "ruff>=0.0.292",
    "mypy>=1.0",
]

[tool.mypy]
python_version = "3.11"
strict = true

[tool.ruff]
target-version = "py311"
line-length = 100
select = ["E", "F", "I", "N", "W", "UP", "B"]
''')

    # Create tests directory
    tests_dir = service_path / "tests"
    tests_dir.mkdir(exist_ok=True)
    test_file = tests_dir / "test_health.py"
    if not test_file.exists():
        test_file.write_text(f'''"""Tests for {service_name}."""

import pytest


async def test_health_check():
    """Test health endpoint returns healthy status."""
    # TODO: Implement actual health check test
    assert True
''')

    print(f"✓ Scaffolded {service_name}")


def main():
    """Main entry point."""
    root = Path(__file__).parent
    os.chdir(root)

    for service in SERVICES:
        create_service_scaffold(service)

    print("\n✓ All services scaffolded!")
    print("\nNext steps:")
    print("1. Run 'uv sync' in each service directory to install dependencies")
    print("2. Implement the MCP server logic in each service's server.py")


if __name__ == "__main__":
    main()
