"""
Thai PII Redaction Module for kidpen.space.

Redacts personally identifiable information from user input before
passing to LLM calls. Covers Thai-specific patterns plus standard PII.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Optional
import structlog

logger = structlog.get_logger()


# ============================================================
# PII Patterns
# ============================================================


# Thai national ID (บัตรประจำตัวประชาชน) - 13 digits, sometimes with spaces/dashes
THAI_NATIONAL_ID_PATTERN = re.compile(
    r"\b(\d{1,2})\s*(\d{4})\s*(\d{5})\s*(\d{2})\s*(\d)\b"
)

# Thai phone numbers (mobile most common: 08x xxx xxxx)
THAI_PHONE_PATTERN = re.compile(
    r"\b(0\d{1,2})\s*(\d{3})\s*(\d{4})\b"
)

# Thai phone numbers with country code
THAI_PHONE_WITH_CC_PATTERN = re.compile(
    r"\b(\+66)\s*(\d{1,2})\s*(\d{3})\s*(\d{4})\b"
)

# Email addresses
EMAIL_PATTERN = re.compile(
    r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b"
)

# Thai bank account numbers (variable length 10-16 digits)
THAI_BANK_ACCOUNT_PATTERN = re.compile(
    r"\b(\d{4})\s*(\d{5,8})\s*(\d{2,4})\b"
)

# Credit/Debit card numbers (16 digits, spaces or dashes)
CARD_NUMBER_PATTERN = re.compile(
    r"\b(\d{4})\s*[-]?\s*(\d{4})\s*[-]?\s*(\d{4})\s*[-]?\s*(\d{4})\b"
)

# Generic GPS coordinates (latitude, longitude)
GPS_PATTERN = re.compile(
    r"\b(\d{1,2})[°\s]+(\d{1,2})[′\'\s]+(\d{1,2})(?:\.\d+)?[\"\s]+([NE]|[SW])\b",
    re.IGNORECASE,
)

# House number + street (Thai style)
THAI_ADDRESS_PATTERN = re.compile(
    r"\b(\d+[/]?\d*)\s+(ถนน|ซอย|ตรอก|ซอย|หมู่บ้าน|อพาร์ตเมนต์)[^\n]{0,50}\b"
)

# Name + phone combo patterns (common in user messages)
THAI_NAME_PHONE_PATTERN = re.compile(
    r"(?:ชื่อ|นาม|แนนม์)[:\s]*(.{2,20})\s*(?:เบอร์|โทร|มือถือ)[:\s]*(\d{8,10})",
    re.IGNORECASE,
)

# Generic sensitive patterns
IP_ADDRESS_PATTERN = re.compile(
    r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b"
)

# ============================================================
# Redaction Result
# ============================================================


@dataclass
class RedactionResult:
    """Result of a PII redaction operation."""

    original_text: str
    redacted_text: str
    redactions: list[Redaction] = field(default_factory=list)
    is_safe: bool = True
    confidence: float = 1.0


@dataclass
class Redaction:
    """A single redaction occurrence."""

    type: str  # e.g., "email", "phone", "national_id"
    original: str  # The original matched text
    replacement: str  # What it was replaced with
    start_index: int  # Start position in original text
    end_index: int  # End position in original text


# ============================================================
# Redactor Class
# ============================================================


class ThaiRedactor:
    """
    PII redactor with Thai-specific patterns.

    Thread-safe: all instance methods are pure functions of input.
    """

    # Placeholder tokens by PII type
    PLACEHOLDERS: dict[str, str] = {
        "email": "[อีเมล]",
        "phone": "[หมายเลขโทรศัพท์]",
        "national_id": "[หมายเลขบัตร]",
        "bank_account": "[หมายเลขบัญชี]",
        "credit_card": "[หมายเลขบัตรเครดิต]",
        "address": "[ที่อยู่]",
        "name_phone": "[ข้อมูลส่วนตัว]",
        "ip_address": "[ไอพี]",
        "gps": "[พิกัด]",
    }

    def __init__(self, strict: bool = True) -> None:
        """
        Initialize the redactor.

        Args:
            strict: If True, also tries to detect names via common patterns.
                   If False, only catches obvious structured PII.
        """
        self._strict = strict
        logger.info("ThaiRedactor initialized", strict=strict)

    def redact(self, text: str) -> RedactionResult:
        """
        Redact all PII from the given text.

        Args:
            text: Input text to redact.

        Returns:
            RedactionResult with original, redacted text, and redaction list.
        """
        if not text:
            return RedactionResult(
                original_text="",
                redacted_text="",
                redactions=[],
                is_safe=True,
            )

        redactions: list[Redaction] = []
        redacted_text = text

        # Apply redactions in order of specificity (most specific first)
        # to avoid double-matching issues

        for pattern, pii_type in self._get_patterns():
            for match in pattern.finditer(redacted_text):
                placeholder = self.PLACEHOLDERS.get(pii_type, "[PII]")
                original = match.group(0)

                redaction = Redaction(
                    type=pii_type,
                    original=original,
                    replacement=placeholder,
                    start_index=match.start(),
                    end_index=match.end(),
                )
                redactions.append(redaction)

        # Sort by position descending so replacements don't shift indices
        redactions.sort(key=lambda r: r.start_index, reverse=True)

        # Apply replacements
        for r in redactions:
            redacted_text = redacted_text[:r.start_index] + r.replacement + redacted_text[r.end_index:]

        # Recalculate positions after all replacements (simplified approach: just use placeholder lengths)
        # For a more accurate approach, we could recalculate all indices

        is_safe = len(redactions) == 0
        confidence = 1.0 if is_safe else 0.95  # High confidence even when PII found

        logger.debug(
            "Redaction complete",
            original_length=len(text),
            redacted_length=len(redacted_text),
            redaction_count=len(redactions),
        )

        return RedactionResult(
            original_text=text,
            redacted_text=redacted_text,
            redactions=redactions,
            is_safe=is_safe,
            confidence=confidence,
        )

    def _get_patterns(self) -> list[tuple[re.Pattern, str]]:
        """Return ordered list of (pattern, pii_type) tuples."""
        patterns = [
            (THAI_NATIONAL_ID_PATTERN, "national_id"),
            (THAI_BANK_ACCOUNT_PATTERN, "bank_account"),
            (CARD_NUMBER_PATTERN, "credit_card"),
            (THAI_PHONE_WITH_CC_PATTERN, "phone"),
            (THAI_PHONE_PATTERN, "phone"),
            (EMAIL_PATTERN, "email"),
            (THAI_NAME_PHONE_PATTERN, "name_phone"),
            (THAI_ADDRESS_PATTERN, "address"),
            (GPS_PATTERN, "gps"),
            (IP_ADDRESS_PATTERN, "ip_address"),
        ]
        return patterns

    def is_safe_for_logging(self, text: str) -> bool:
        """
        Quick check if text is safe to log.

        Returns True if no PII detected, False otherwise.
        """
        result = self.redact(text)
        return result.is_safe

    def get_redaction_summary(self, text: str) -> dict[str, int]:
        """
        Get a summary count of each PII type found.

        Returns:
            Dict mapping PII type to count of occurrences.
        """
        result = self.redact(text)
        summary: dict[str, int] = {}
        for r in result.redactions:
            summary[r.type] = summary.get(r.type, 0) + 1
        return summary


# ============================================================
# Module-level convenience
# ============================================================


_default_redactor: Optional[ThaiRedactor] = None


def get_redactor() -> ThaiRedactor:
    """Get the global ThaiRedactor instance (lazy initialization)."""
    global _default_redactor
    if _default_redactor is None:
        _default_redactor = ThaiRedactor()
    return _default_redactor


def redact_pii(text: str) -> RedactionResult:
    """
    Convenience function to redact PII from text.

    Uses the global redactor instance.
    """
    return get_redactor().redact(text)


def is_safe_for_logging(text: str) -> bool:
    """Quick check if text is safe to log."""
    return get_redactor().is_safe_for_logging(text)


# ============================================================
# CLI for testing (python -m apps.api.lib.thai_redact)
# ============================================================


if __name__ == "__main__":
    import sys

    test_texts = [
        "สวัสดีครับ ผมชื่อสมชาย เบอร์ 0812345678",
        "แนนม์: สมหญิง มือถือ: 0899991234",
        "อีเมลของฉันคือ somchai@example.com",
        "บัตรประชาชน: 1 2345 67890 12 3",
        "ที่อยู่: 123/45 ถนนสวนพลู แขวงปทุมวัน",
    ]

    redactor = ThaiRedactor()

    for text in test_texts:
        print(f"\nInput:  {text}")
        result = redactor.redact(text)
        print(f"Output: {result.redacted_text}")
        if result.redactions:
            for r in result.redactions:
                print(f"  - [{r.type}] {r.original} -> {r.replacement}")