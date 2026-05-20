#!/usr/bin/env python3
"""MCP server for RAG Curriculum Service.

Tools:
- rag.query: Semantic search over IPST curriculum embeddings

Uses pgvector for cosine similarity search over curriculum_embeddings table.
"""

from __future__ import annotations

import os
from typing import Any

from mcp.server.fastmcp import FastMCP

mcp = FastMCP("rag-curriculum")

# Mock curriculum embeddings for demonstration
# In production, this would query pgvector
MOCK_EMBEDDINGS: dict[str, dict[str, Any]] = {
    "11111111-0000-0000-0000-000000000001": {
        "kc_id": "11111111-0000-0000-0000-000000000001",
        "chunk": "จำนวนเต็มและการดำเนินการ - ศึกษาคุณสมบัติของจำนวนเต็ม การบวก ลบ คูณ หารจำนวนเต็ม รวมถึงการใช้เส้นจำนวนในการแสดงความสัมพันธ์",
        "source_kc_id": "11111111-0000-0000-0000-000000000001",
    },
    "11111111-0000-0000-0000-000000000002": {
        "kc_id": "11111111-0000-0000-0000-000000000002",
        "chunk": "เศษส่วนและทศนิยม - การแปลงเศษส่วนเป็นทศนิยม การบวกลบคูณหารเศษส่วนและทศนิยม",
        "source_kc_id": "11111111-0000-0000-0000-000000000002",
    },
    "11111111-0000-0000-0000-000000000003": {
        "kc_id": "11111111-0000-0000-0000-000000000003",
        "chunk": "อัตราส่วนและร้อยละ - อัตราส่วน สัดส่วน และการคำนวณร้อยละ",
        "source_kc_id": "11111111-0000-0000-0000-000000000003",
    },
    "11111111-0000-0000-0000-000000000006": {
        "kc_id": "11111111-0000-0000-0000-000000000006",
        "chunk": "สมการเชิงเส้นตัวแปรเดียว - การแก้สมการเชิงเส้นตัวแปรเดียว ax + b = c โดยใช้การดำเนินการย้อนกลับ",
        "source_kc_id": "11111111-0000-0000-0000-000000000006",
    },
    "33333333-0000-0000-0000-000000000005": {
        "kc_id": "33333333-0000-0000-0000-000000000005",
        "chunk": "สมการกำลังสอง - การแก้สมการกำลังสอง ax² + bx + c = 0 โดยใช้สูตร กำลังสองสมบูรณ์ หรือการแยกตัวประกอบ",
        "source_kc_id": "33333333-0000-0000-0000-000000000005",
    },
    "33333333-0000-0000-0000-000000000006": {
        "kc_id": "33333333-0000-0000-0000-000000000006",
        "chunk": "ตรีโกณมิติเบื้องต้น - อัตราส่วนตรีโกณมิติ sin θ, cos θ, tan θ ในรูปสามเหลี่ยมมุมฉาก",
        "source_kc_id": "33333333-0000-0000-0000-000000000006",
    },
}


def _compute_similarity(query: str, chunk: str) -> float:
    """Compute a simple similarity score between query and chunk.

    In production, this would use actual embeddings and cosine similarity.
    For now, we use a simple keyword overlap heuristic.
    """
    query_words = set(query.lower().split())
    chunk_words = set(chunk.lower().split())

    # Simple Jaccard similarity
    intersection = query_words & chunk_words
    union = query_words | chunk_words

    if not union:
        return 0.0

    return len(intersection) / len(union)


def _semantic_search(
    query: str,
    kc_id: str | None = None,
    top_k: int = 5,
) -> list[dict[str, Any]]:
    """Perform semantic search over curriculum embeddings.

    In production, this would use pgvector cosine similarity:
    SELECT chunk, 1 - (embedding <=> query_embedding) as score
    FROM curriculum_embeddings
    WHERE source_kc_id = kc_id OR kc_id IS NULL
    ORDER BY embedding <=> query_embedding
    LIMIT top_k;
    """
    results: list[dict[str, Any]] = []

    for embedding_id, data in MOCK_EMBEDDINGS.items():
        # Filter by KC if specified
        if kc_id and data["source_kc_id"] != kc_id:
            continue

        score = _compute_similarity(query, data["chunk"])

        results.append({
            "chunk": data["chunk"],
            "score": round(score, 4),
            "source_kc_id": data["source_kc_id"],
        })

    # Sort by score descending
    results.sort(key=lambda x: x["score"], reverse=True)

    # Return top_k results
    return results[:top_k]


@mcp.tool()
async def query(
    student_id: str,
    query: str,
    kc_id: str | None = None,
    top_k: int = 5,
) -> dict[str, Any]:
    """Semantic search over IPST curriculum embeddings.

    Args:
        student_id: Student identifier (for RLS - not used in mock)
        query: Search query text
        kc_id: Optional KC ID to scope search to
        top_k: Maximum number of results to return

    Returns:
        Dict with passages list containing chunk, score, and source_kc_id
    """
    if not query:
        return {"passages": []}

    passages = _semantic_search(query, kc_id, top_k)

    return {"passages": passages}


@mcp.tool()
async def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "healthy", "service": "rag-curriculum"}


if __name__ == "__main__":
    mcp.run()