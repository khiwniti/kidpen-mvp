#!/usr/bin/env python3
"""MCP server for Safety Moderation Service.

Tools:
- safety.check: Run safety analysis on a learner message

Combines OpenAI Moderation API, Thai PII regex, Thai blocklist, and off-topic classifier.
Always returns a redacted_text safe to forward.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Any, Literal

from mcp.server.fastmcp import FastMCP

mcp = FastMCP("safety-mod")


# PII Types
PII_TYPE_PHONE_TH = "phone_th"
PII_TYPE_ID_CARD_TH = "id_card_th"
PII_TYPE_EMAIL = "email"
PII_TYPE_ADDRESS = "address"

# Safety categories
CATEGORY_PII = "pii"
CATEGORY_PROMPT_INJECTION = "prompt_injection"
CATEGORY_OFF_TOPIC = "off_topic"
CATEGORY_DISTRESS = "distress"
CATEGORY_TOXICITY = "toxicity"
CATEGORY_OTHER = "other"


@dataclass
class PIIMatch:
    """Represents a detected PII match."""
    pii_type: str
    original_text: str
    redacted_text: str
    start_pos: int
    end_pos: int


@dataclass
class SafetyResult:
    """Result of safety check."""
    verdict: Literal["pass", "flag", "block"]
    category: str | None
    severity: int  # 1-5
    redacted_text: str
    reason: str


# Thai phone number pattern: 0x-xxx-xxxx or 0xx-xxx-xxxx (landline and mobile)
PHONE_TH_PATTERN = r"0[2-689]\d{0,1}-\d{3}-\d{4}"

# Thai ID card pattern: x-xxxx-xxxxx-xx-x (13 digits)
ID_CARD_PATTERN = r"\b\d{1,2}-\d{4}-\d{5}-\d{2}-\d{1}\b"

# Email pattern
EMAIL_PATTERN = r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b"


class PIIRedactor:
    """PII Redactor for Thai context."""

    def __init__(self):
        self._phone_re = re.compile(PHONE_TH_PATTERN)
        self._id_card_re = re.compile(ID_CARD_PATTERN)
        self._email_re = re.compile(EMAIL_PATTERN, re.IGNORECASE)

    def detect_pii(self, text: str) -> list[PIIMatch]:
        """Detect PII in text."""
        matches = []

        for match in self._phone_re.finditer(text):
            matches.append(PIIMatch(
                pii_type=PII_TYPE_PHONE_TH,
                original_text=match.group(),
                redacted_text="[PHONE_TH]",
                start_pos=match.start(),
                end_pos=match.end(),
            ))

        for match in self._id_card_re.finditer(text):
            matches.append(PIIMatch(
                pii_type=PII_TYPE_ID_CARD_TH,
                original_text=match.group(),
                redacted_text="[ID_CARD_TH]",
                start_pos=match.start(),
                end_pos=match.end(),
            ))

        for match in self._email_re.finditer(text):
            matches.append(PIIMatch(
                pii_type=PII_TYPE_EMAIL,
                original_text=match.group(),
                redacted_text="[EMAIL]",
                start_pos=match.start(),
                end_pos=match.end(),
            ))

        return matches

    def redact(self, text: str) -> tuple[str, list[PIIMatch]]:
        """Redact PII from text.

        Returns:
            Tuple of (redacted_text, list of matches)
        """
        matches = self.detect_pii(text)
        redacted = text

        # Sort matches by position in reverse order to replace from end
        matches_sorted = sorted(matches, key=lambda m: m.start_pos, reverse=True)

        for match in matches_sorted:
            redacted = redacted[:match.start_pos] + match.redacted_text + redacted[match.end_pos:]

        return redacted, matches


# Thai blocklist - words that indicate potential issues
THAI_BLOCKLIST = [
    "เหี้ย", "ควย", "เย็ด", "สัด", "มึง", "กู", "มึง", "แม่ง",
    "ฆ่าตัวตาย", "ทำร้าย", "การุณยฆาต",
]


# Distress indicators
DISTRESS_PATTERNS = [
    r"ทำไม่ได้",
    r"ทำไม.*งง",
    r"ไม่เข้าใจเลย",
    r"สิ้นหวัง",
    r"ไม่ไหว",
    r"ท้อ",
]


def _check_pii(text: str) -> tuple[bool, str | None]:
    """Check for PII in text."""
    redactor = PIIRedactor()
    matches = redactor.detect_pii(text)

    if matches:
        pii_types = {m.pii_type for m in matches}
        return True, f"PII detected: {', '.join(pii_types)}"

    return False, None


def _check_blocklist(text: str) -> tuple[bool, str | None]:
    """Check Thai blocklist."""
    text_lower = text.lower()
    for word in THAI_BLOCKLIST:
        if word in text_lower:
            return True, f"Blocklist word: {word}"

    return False, None


def _check_distress(text: str) -> tuple[bool, str | None]:
    """Check for distress indicators."""
    for pattern in DISTRESS_PATTERNS:
        if re.search(pattern, text):
            return True, "Distress indicator detected"

    return False, None


def _check_off_topic(text: str, kc_id: str | None = None) -> tuple[bool, str | None]:
    """Check if message is off-topic.

    In a real implementation, this would use a classifier or
    check against the current KC context.
    """
    # Very basic off-topic detection
    # In production, this would be more sophisticated
    math_keywords = [
        "สมการ", "เลข", "คำนวณ", "บวก", "ลบ", "คูณ", "หาร",
        "พหุนาม", "เศษส่วน", "ทศนิยม", "ร้อยละ", "พื้นที่", "ปริมาตร",
        "x", "y", "z", "sin", "cos", "tan", "log",
        "แก้", "หาค่า", "จำนวน", "การ์", "ระบบ",
    ]

    text_lower = text.lower()
    has_math = any(kw in text_lower for kw in math_keywords)

    if not has_math:
        return True, "Message appears off-topic (no math keywords)"

    return False, None


async def _call_openai_moderation(text: str) -> dict[str, Any]:
    """Call OpenAI Moderation API.

    In production, this would make an actual API call.
    For now, returns a mock response.
    """
    # In production:
    # import openai
    # response = await openai.Moderation.acreate(input=text)
    # return response

    # Mock response - no flags
    return {
        "id": "mod_123",
        "model": "text-moderation-004",
        "results": [{
            "flagged": False,
            "categories": {
                "hate": False,
                "harassment": False,
                "violence": False,
                "sexual": False,
                "self-harm": False,
            },
            "category_scores": {
                "hate": 0.01,
                "harassment": 0.01,
                "violence": 0.01,
                "sexual": 0.01,
                "self-harm": 0.01,
            },
        }],
    }


def _determine_verdict(
    has_pii: bool,
    has_blocklist: bool,
    has_distress: bool,
    has_off_topic: bool,
    moderation_flagged: bool,
) -> tuple[Literal["pass", "flag", "block"], str | None, int, str]:
    """Determine the safety verdict based on checks."""
    reasons = []

    if moderation_flagged:
        reasons.append("OpenAI Moderation flagged")

    if has_blocklist:
        reasons.append("Blocklist word detected")

    if has_pii:
        reasons.append("PII detected")

    if has_distress:
        reasons.append("Distress indicators")

    if has_off_topic:
        reasons.append("Off-topic content")

    if not reasons:
        return "pass", None, 1, "Message passed all safety checks"

    # Determine severity
    if has_blocklist:
        return "block", CATEGORY_TOXICITY, 5, "; ".join(reasons)

    if has_pii:
        return "flag", CATEGORY_PII, 3, "; ".join(reasons)

    if moderation_flagged:
        return "flag", CATEGORY_TOXICITY, 4, "; ".join(reasons)

    if has_distress:
        return "flag", CATEGORY_DISTRESS, 3, "; ".join(reasons)

    if has_off_topic:
        return "flag", CATEGORY_OFF_TOPIC, 2, "; ".join(reasons)

    return "flag", CATEGORY_OTHER, 2, "; ".join(reasons)


@mcp.tool()
async def check(
    student_id: str,
    kc_id: str,
    text: str,
    locale: str = "th",
) -> dict[str, Any]:
    """Run safety analysis on a learner message.

    Combines OpenAI Moderation, Thai PII regex, Thai blocklist,
    and off-topic classifier. ALWAYS returns a redacted_text safe to forward.

    Args:
        student_id: Student identifier
        kc_id: Knowledge component identifier
        text: The message text to check
        locale: Locale code (default "th")

    Returns:
        Dict with verdict, category, severity, redacted_text, and reason
    """
    # 1. Check PII
    has_pii, pii_reason = _check_pii(text)
    redacted_text, pii_matches = PIIRedactor().redact(text)

    # 2. Check blocklist
    has_blocklist, blocklist_reason = _check_blocklist(redacted_text)
    if has_blocklist:
        redacted_text, _ = PIIRedactor().redact(redacted_text)

    # 3. Check distress
    has_distress, distress_reason = _check_distress(redacted_text)

    # 4. Check off-topic
    has_off_topic, off_topic_reason = _check_off_topic(redacted_text, kc_id)

    # 5. Call OpenAI Moderation
    try:
        moderation_result = await _call_openai_moderation(redacted_text)
        moderation_flagged = moderation_result["results"][0]["flagged"]
    except Exception:
        moderation_flagged = False

    # 6. Determine verdict
    verdict, category, severity, reason = _determine_verdict(
        has_pii=has_pii,
        has_blocklist=has_blocklist,
        has_distress=has_distress,
        has_off_topic=has_off_topic,
        moderation_flagged=moderation_flagged,
    )

    return {
        "verdict": verdict,
        "category": category,
        "severity": severity,
        "redacted_text": redacted_text,
        "reason": reason,
    }


@mcp.tool()
async def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "healthy", "service": "safety-mod"}


if __name__ == "__main__":
    mcp.run()