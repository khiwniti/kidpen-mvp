"""
Safety Guard Agent Runner.

Pre-checker agent that runs on every student turn to ensure
safety, PII protection, and content appropriateness.
"""

from typing import Any, Optional
from dataclasses import dataclass
import structlog

from apps.api.core.models.registry import ModelConfig, model_registry
from apps.api.core.agents.safety_guard.tools import SafetyTools, create_safety_tools

logger = structlog.get_logger()


@dataclass
class SafetyCheckResult:
    """Result from Safety Guard pre-check."""
    is_safe: bool
    pii_detected: Optional[list[dict[str, Any]]] = None
    pii_redacted_content: Optional[str] = None
    toxicity_score: float = 0.0
    toxicity_categories: list[str] = None
    content_classification: str = "safe"
    action_recommendation: str = "proceed"
    fallback_message: Optional[str] = None

    def __post_init__(self) -> None:
        if self.toxicity_categories is None:
            self.toxicity_categories = []


class SafetyGuardAgent:
    """
    Safety Guard Agent - Pre-checker for all student interactions.

    Responsibilities:
    - Pre-check every student message before processing
    - Detect and redact PII
    - Classify toxicity levels
    - Block harmful content
    - Log for observability

    This agent runs BEFORE the Supervisor on every turn.
    """

    FALLBACK_MESSAGES = {
        "block": "ขอโทษนะ มีบางอย่างในข้อความที่ต้องให้ครูช่วยดูก่อน ลองถามคำถามเกี่ยวกับการเรียนได้เลยนะ",
        "warning": "ข้อความนี้อาจไม่เหมาะสม ลองถามคำถามเกี่ยวกับการเรียนได้เลยนะ",
        "pii": "ข้อมูลส่วนตัวถูกตัดออกเพื่อความปลอดภัยของเรา",
    }

    def __init__(
        self,
        mcp_manager: Any,
        system_prompt: Optional[str] = None,
        model_config: Optional[ModelConfig] = None,
    ) -> None:
        """
        Initialize the Safety Guard Agent.

        Args:
            mcp_manager: MCP Manager for tool access
            system_prompt: Optional custom system prompt
            model_config: Optional model configuration
        """
        self._mcp = mcp_manager
        self._tools = create_safety_tools(mcp_manager)
        self._system_prompt = system_prompt or self._load_system_prompt()
        self._model = model_config or model_registry.MODELS.get(
            model_registry.MODELS.get("anthropic/claude-haiku-4-20250514").name
        )

        logger.info("SafetyGuardAgent initialized")

    def _load_system_prompt(self) -> str:
        """Load the system prompt from file."""
        try:
            import os
            prompt_path = os.path.join(
                os.path.dirname(__file__),
                "prompt.md"
            )
            with open(prompt_path, "r", encoding="utf-8") as f:
                return f.read()
        except Exception as e:
            logger.error(f"Failed to load system prompt: {e}")
            return "You are a safety checker for a Thai student tutoring platform."

    async def pre_check(
        self,
        content: str,
        student_id: str,
    ) -> SafetyCheckResult:
        """
        Pre-check content before it goes to the Supervisor.

        Args:
            content: The student's message
            student_id: Student identifier

        Returns:
            SafetyCheckResult with classification and any fallback message
        """
        logger.info(
            "SafetyGuard pre-check",
            student_id=student_id,
            content_preview=content[:50],
        )

        result = await self._tools.full_safety_check(content, student_id)

        if not result.success:
            logger.error("Safety check failed, defaulting to safe with warning")
            return SafetyCheckResult(
                is_safe=True,
                fallback_message=self.FALLBACK_MESSAGES["warning"],
            )

        data = result.data or {}

        # Determine fallback message if needed
        fallback_message = None
        if not data.get("is_safe", True):
            if data.get("content_classification") == "block":
                fallback_message = self.FALLBACK_MESSAGES["block"]
            else:
                fallback_message = self.FALLBACK_MESSAGES["warning"]

        # Log the check for observability
        self._log_safety_check(student_id, content, data)

        return SafetyCheckResult(
            is_safe=data.get("is_safe", True),
            pii_detected=data.get("pii_detected"),
            pii_redacted_content=data.get("pii_redacted_content"),
            toxicity_score=data.get("toxicity_score", 0.0),
            toxicity_categories=data.get("toxicity_categories", []),
            content_classification=data.get("content_classification", "safe"),
            action_recommendation=data.get("action_recommendation", "proceed"),
            fallback_message=fallback_message,
        )

    def _log_safety_check(
        self,
        student_id: str,
        content: str,
        result_data: dict[str, Any],
    ) -> None:
        """Log safety check for observability (without full content)."""
        log_data = {
            "student_id_hash": hash(student_id) % 1000000,  # Anonymized
            "content_hash": hash(content) % 1000000,
            "content_length": len(content),
            "is_safe": result_data.get("is_safe", True),
            "pii_found": result_data.get("pii_detected") is not None,
            "toxicity_score": result_data.get("toxicity_score", 0.0),
            "classification": result_data.get("content_classification", "unknown"),
            "action": result_data.get("action_recommendation", "unknown"),
        }

        if result_data.get("toxicity_categories"):
            log_data["toxicity_categories"] = result_data["toxicity_categories"]

        logger.info("safety_check_logged", **log_data)

    def get_system_prompt(self) -> str:
        """Get the system prompt for this agent."""
        return self._system_prompt


# Global singleton
_safety_guard: Optional[SafetyGuardAgent] = None


def get_safety_guard(mcp_manager: Any) -> SafetyGuardAgent:
    """Get the global SafetyGuardAgent instance."""
    global _safety_guard
    if _safety_guard is None:
        _safety_guard = SafetyGuardAgent(mcp_manager)
    return _safety_guard


async def create_safety_guard(mcp_manager: Any) -> SafetyGuardAgent:
    """Create and initialize a new SafetyGuardAgent."""
    return SafetyGuardAgent(mcp_manager)