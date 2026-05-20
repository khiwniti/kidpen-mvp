#!/usr/bin/env python3
"""MCP server for kidpen.space service."""

import asyncio
from mcp.server.fastmcp import FastMCP

mcp = FastMCP(__name__)


@mcp.tool()
async def health() -> dict:
    """Health check endpoint."""
    return {"status": "healthy", "service": __name__}


if __name__ == "__main__":
    mcp.run()
