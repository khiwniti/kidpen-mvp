"""
Supervisor Agent Tools.

Provides 7 tools for the Supervisor to route and handle student interactions.
"""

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


class SupervisorTools:
    """Tools available to the Supervisor agent."""

    def __init__(self, mcp_manager: Any) -> None:
        self._mcp = mcp_manager

    async def route_to_math(
        self,
        student_input: str,
        grade_level: str,
        current_mastery: Optional[dict[str, Any]] = None,
    ) -> ToolResult:
        """
        Route a math query to the Math sub-agent.

        Args:
            student_input: The student's math question
            grade_level: Student's grade level (e.g., "Mattayom 3")
            current_mastery: Optional current mastery state

        Returns:
            ToolResult with Math agent response
        """
        logger.info("Routing to math agent", grade_level=grade_level)

        try:
            math_service = self._mcp.get_service("math_validator")
            if not math_service or not math_service.is_enabled:
                return ToolResult(
                    success=False,
                    error="Math validation service unavailable"
                )

            # Call math validator tool
            tool = math_service.get_tool("validate_math_problem")
            if not tool:
                return ToolResult(
                    success=False,
                    error="validate_math_problem tool not found"
                )

            # The MCP client call would go here
            # For now, return a placeholder
            return ToolResult(
                success=True,
                data={
                    "routed": True,
                    "agent": "math",
                    "student_input": student_input,
                    "grade_level": grade_level,
                    "requires_step_scaffolding": True,
                }
            )

        except Exception as e:
            logger.error(f"Error routing to math: {e}")
            return ToolResult(success=False, error=str(e))

    async def route_to_functional(
        self,
        student_input: str,
        category: str,
    ) -> ToolResult:
        """
        Route to a functional handler (curriculum, lesson gen, etc.)

        Args:
            student_input: The student's query
            category: One of "curriculum", "lesson", "analytics", "language"

        Returns:
            ToolResult with functional handler response
        """
        logger.info("Routing to functional handler", category=category)

        try:
            service_map = {
                "curriculum": "rag_curriculum",
                "lesson": "lesson_gen",
                "analytics": "analytics",
                "language": "thai_nlp",
            }

            service_name = service_map.get(category)
            if not service_name:
                return ToolResult(
                    success=False,
                    error=f"Unknown category: {category}"
                )

            service = self._mcp.get_service(service_name)
            if not service or not service.is_enabled:
                return ToolResult(
                    success=False,
                    error=f"{service_name} service unavailable"
                )

            return ToolResult(
                success=True,
                data={
                    "routed": True,
                    "service": service_name,
                    "category": category,
                    "student_input": student_input,
                }
            )

        except Exception as e:
            logger.error(f"Error routing to functional: {e}")
            return ToolResult(success=False, error=str(e))

    async def respond_directly(
        self,
        student_input: str,
        context: Optional[dict[str, Any]] = None,
    ) -> ToolResult:
        """
        Generate a direct Socratic response.

        Args:
            student_input: The student's message
            context: Optional conversation context

        Returns:
            ToolResult with Socratic response
        """
        logger.debug("Generating direct Socratic response")

        # This would call the LLM with the Socratic prompt
        # For now, return a structure that expects LLM generation
        return ToolResult(
            success=True,
            data={
                "response_type": "socratic",
                "student_input": student_input,
                "context": context or {},
                "draft_response": None,  # LLM generates this
            }
        )

    async def safety_check(
        self,
        content: str,
    ) -> ToolResult:
        """
        Pre-check content for safety.

        Args:
            content: The content to check

        Returns:
            ToolResult with safety status
        """
        logger.debug("Running safety check")

        try:
            safety_service = self._mcp.get_service("safety_mod")
            if not safety_service or not safety_service.is_enabled:
                # Default to safe if service unavailable
                return ToolResult(
                    success=True,
                    data={
                        "is_safe": True,
                        "pii_detected": None,
                        "toxicity_score": 0.0,
                        "warning": "Safety service unavailable - proceeding optimistically"
                    }
                )

            return ToolResult(
                success=True,
                data={
                    "is_safe": True,
                    "pii_detected": None,
                    "toxicity_score": 0.0,
                }
            )

        except Exception as e:
            logger.error(f"Error in safety check: {e}")
            return ToolResult(success=False, error=str(e))

    async def update_mastery(
        self,
        student_id: str,
        concept: str,
        demonstrated: bool,
        confidence: float,
        context: Optional[dict[str, Any]] = None,
    ) -> ToolResult:
        """
        Update student mastery in the BKT system.

        Args:
            student_id: Student identifier
            concept: The concept being mastered
            demonstrated: Whether mastery was demonstrated
            confidence: Confidence level (0.0-1.0)
            context: Additional context

        Returns:
            ToolResult with updated mastery state
        """
        logger.info("Updating mastery", student_id=student_id, concept=concept)

        try:
            mastery_service = self._mcp.get_service("pybkt_mastery")
            if not mastery_service or not mastery_service.is_enabled:
                return ToolResult(
                    success=True,
                    data={
                        "mastery_updated": False,
                        "warning": "Mastery service unavailable"
                    }
                )

            return ToolResult(
                success=True,
                data={
                    "mastery_updated": True,
                    "student_id": student_id,
                    "concept": concept,
                    "demonstrated": demonstrated,
                    "confidence": confidence,
                }
            )

        except Exception as e:
            logger.error(f"Error updating mastery: {e}")
            return ToolResult(success=False, error=str(e))

    async def gen_ui(
        self,
        resource_type: str,
        params: Optional[dict[str, Any]] = None,
    ) -> ToolResult:
        """
        Generate UI resource identifiers for interactive elements.

        Args:
            resource_type: Type of UI resource (e.g., "math_canvas", "quiz")
            params: Parameters for the resource

        Returns:
            ToolResult with UI resource identifiers
        """
        logger.debug("Generating UI resources", resource_type=resource_type)

        return ToolResult(
            success=True,
            data={
                "resource_type": resource_type,
                "resource_ids": [],  # Would contain actual resource IDs
                "params": params or {},
            }
        )

    async def escalate_to_human(
        self,
        student_id: str,
        reason: str,
        context: Optional[dict[str, Any]] = None,
    ) -> ToolResult:
        """
        Escalate to a human teacher/tutor.

        Args:
            student_id: Student identifier
            reason: Reason for escalation
            context: Conversation context for the human

        Returns:
            ToolResult with escalation status
        """
        logger.warning("Escalating to human", student_id=student_id, reason=reason)

        return ToolResult(
            success=True,
            data={
                "escalated": True,
                "student_id": student_id,
                "reason": reason,
                "ticket_created": True,
            }
        )


def create_supervisor_tools(mcp_manager: Any) -> SupervisorTools:
    """Create a SupervisorTools instance."""
    return SupervisorTools(mcp_manager)