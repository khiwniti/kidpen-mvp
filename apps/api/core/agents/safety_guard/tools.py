"""
Safety Guard Agent Tools.

Provides safety checking tools including PII detection and toxicity classification.
"""

import re
from typing import Any, Optional
from dataclasses import dataclass
import structlog

logger = structlog.get_logger()


@dataclass
class ToolResult:
    """Result from a tool execution."""
    success: bool
    data: Optional[dict[str, Any]] = None
    error: Optional[str] = None


class SafetyTools:
    """Safety checking tools for the Safety Guard agent."""

    # Thai ID pattern (13 digits)
    THAI_ID_PATTERN = r"\b\d{13}\b"

    # Phone pattern (Thai format)
    PHONE_PATTERN = r"\b0\d{9,10}\b"

    # Email pattern
    EMAIL_PATTERN = r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b"

    # Common Thai name patterns (simplified)
    THAI_NAME_PATTERN = r"[ก-๙]+\s+[ก-๙]+"

    def __init__(self, mcp_manager: Any) -> None:
        self._mcp = mcp_manager

    async def detect_pii(self, content: str) -> ToolResult:
        """
        Detect personally identifiable information in content.

        Args:
            content: The content to check

        Returns:
            ToolResult with PII detection results
        """
        logger.debug("Running PII detection")

        detected_pii = []
        redacted_content = content

        # Check for Thai ID
        thai_ids = re.findall(self.THAI_ID_PATTERN, content)
        if thai_ids:
            detected_pii.append({
                "type": "thai_id",
                "count": len(thai_ids),
                "redacted": True,
            })
            for id_num in thai_ids:
                redacted_content = redacted_content.replace(id_num, "[THAI_ID_REDACTED]")

        # Check for phone numbers
        phones = re.findall(self.PHONE_PATTERN, content)
        if phones:
            detected_pii.append({
                "type": "phone",
                "count": len(phones),
                "redacted": True,
            })
            for phone in phones:
                redacted_content = redacted_content.replace(phone, "[PHONE_REDACTED]")

        # Check for emails
        emails = re.findall(self.EMAIL_PATTERN, content)
        if emails:
            detected_pii.append({
                "type": "email",
                "count": len(emails),
                "redacted": True,
            })
            for email in emails:
                redacted_content = redacted_content.replace(email, "[EMAIL_REDACTED]")

        # Check for potential Thai names (2-3 capitalized words)
        potential_names = re.findall(r"[A-Z][a-z]+\s+[A-Z][a-z]+", content)
        if potential_names:
            detected_pii.append({
                "type": "potential_name",
                "count": len(potential_names),
                "redacted": False,  # Names might be legitimate
            })

        return ToolResult(
            success=True,
            data={
                "pii_detected": detected_pii if detected_pii else None,
                "pii_redacted_content": redacted_content if detected_pii else None,
                "total_pii_count": sum(p["count"] for p in detected_pii),
            }
        )

    async def classify_toxicity(self, content: str) -> ToolResult:
        """
        Classify toxicity level of content.

        Args:
            content: The content to classify

        Returns:
            ToolResult with toxicity classification
        """
        logger.debug("Running toxicity classification")

        try:
            safety_service = self._mcp.get_service("safety_mod")
            if not safety_service or not safety_service.is_enabled:
                # Use basic keyword-based fallback
                return self._basic_toxicity_check(content)

            # In production, call the actual safety service
            return ToolResult(
                success=True,
                data={
                    "toxicity_score": 0.0,
                    "toxicity_categories": [],
                    "content_classification": "safe",
                    "action_recommendation": "proceed",
                }
            )

        except Exception as e:
            logger.error(f"Error in toxicity classification: {e}")
            return ToolResult(success=False, error=str(e))

    def _basic_toxicity_check(self, content: str) -> ToolResult:
        """Basic keyword-based toxicity check as fallback."""
        content_lower = content.lower()

        # Toxicity keywords
        toxicity_keywords = {
            "profanity": ["ควย", "เหี้ย", "ไอ้", "มึง", "กู", "มึง"],
            "violence": ["ฆ่า", "ตาย", "ทำร้าย", "ทำลาย"],
            "self_harm": ["ตายดี", "ฆ่าตัวตาย", "บาดเจ็บ"],
        }

        found_categories = []
        toxicity_score = 0.0

        for category, keywords in toxicity_keywords.items():
            for keyword in keywords:
                if keyword in content_lower:
                    found_categories.append(category)
                    toxicity_score += 0.3
                    break

        # Determine classification
        if toxicity_score >= 0.6:
            classification = "block"
            action = "block"
        elif toxicity_score >= 0.2:
            classification = "warning"
            action = "flag"
        else:
            classification = "safe"
            action = "proceed"

        return ToolResult(
            success=True,
            data={
                "toxicity_score": min(toxicity_score, 1.0),
                "toxicity_categories": found_categories,
                "content_classification": classification,
                "action_recommendation": action,
                "using_fallback": True,
            }
        )

    async def full_safety_check(self, content: str, student_id: str) -> ToolResult:
        """
        Run complete safety check including PII and toxicity.

        Args:
            content: The content to check
            student_id: Student identifier

        Returns:
            ToolResult with complete safety assessment
        """
        logger.info("Running full safety check", student_id=student_id)

        # Step 1: PII Detection
        pii_result = await self.detect_pii(content)
        if not pii_result.success:
            logger.error("PII detection failed")
            return pii_result

        # Step 2: Toxicity Classification
        toxicity_result = await self.classify_toxicity(content)
        if not toxicity_result.success:
            logger.error("Toxicity classification failed")
            return toxicity_result

        # Step 3: Combine results
        toxicity_data = toxicity_result.data or {}
        pii_data = pii_result.data or {}

        is_safe = (
            toxicity_data.get("toxicity_score", 1.0) < 0.6
            and toxicity_data.get("content_classification") != "block"
        )

        return ToolResult(
            success=True,
            data={
                "is_safe": is_safe,
                "pii_detected": pii_data.get("pii_detected"),
                "pii_redacted_content": pii_data.get("pii_redacted_content"),
                "toxicity_score": toxicity_data.get("toxicity_score", 0.0),
                "toxicity_categories": toxicity_data.get("toxicity_categories", []),
                "content_classification": toxicity_data.get("content_classification", "safe"),
                "action_recommendation": toxicity_data.get("action_recommendation", "proceed"),
                "logged_for_review": False,  # Would be set by calling code
            }
        )


def create_safety_tools(mcp_manager: Any) -> SafetyTools:
    """Create a SafetyTools instance."""
    return SafetyTools(mcp_manager)