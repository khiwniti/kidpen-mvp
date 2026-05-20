"""
Supervisor Agent Runner.

Main orchestrator agent that handles student interactions,
routes to specialists, and enforces Socratic methodology.
"""

from typing import Any, Optional
from dataclasses import dataclass
import structlog

from apps.api.core.models.registry import model_registry, ModelConfig
from apps.api.core.agents.supervisor.tools import SupervisorTools, create_supervisor_tools

logger = structlog.get_logger()


@dataclass
class SupervisorResponse:
    """Structured response from the Supervisor agent."""
    draft_response: str
    ui_resources: Optional[list[str]] = None
    mastery_signal: Optional[dict[str, Any]] = None
    next_action_hint: str = "respond_directly"
    routing_decision: Optional[dict[str, Any]] = None


class SupervisorAgent:
    """
    Supervisor Agent - Main orchestrator for the Socratic tutor.

    Responsibilities:
    - Handle all student interactions
    - Route to specialist agents (Math, Functional)
    - Enforce Socratic methodology (never-tell rule)
    - Track mastery through BKT system
    - Pre-check safety on every turn
    """

    def __init__(
        self,
        mcp_manager: Any,
        system_prompt: Optional[str] = None,
        model_config: Optional[ModelConfig] = None,
    ) -> None:
        """
        Initialize the Supervisor Agent.

        Args:
            mcp_manager: MCP Manager for tool access
            system_prompt: Optional custom system prompt
            model_config: Optional model configuration
        """
        self._mcp = mcp_manager
        self._tools = create_supervisor_tools(mcp_manager)
        self._system_prompt = system_prompt or self._load_system_prompt()
        self._model = model_config or model_registry.get_primary_model()

        logger.info(
            "SupervisorAgent initialized",
            model=self._model.display_name,
            tools_count=7,
        )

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
            return "You are a helpful Socratic tutor for Thai students."

    async def run(
        self,
        student_input: str,
        student_id: str,
        grade_level: str,
        conversation_context: Optional[dict[str, Any]] = None,
    ) -> SupervisorResponse:
        """
        Process a student input and generate a response.

        Args:
            student_input: The student's message
            student_id: Student identifier
            grade_level: Student's grade level
            conversation_context: Optional prior conversation state

        Returns:
            SupervisorResponse with draft response and metadata
        """
        logger.info(
            "Supervisor processing input",
            student_id=student_id,
            grade_level=grade_level,
            input_preview=student_input[:100],
        )

        # Step 1: Safety check every turn
        safety_result = await self._tools.safety_check(student_input)
        if not safety_result.success or not safety_result.data.get("is_safe", True):
            logger.warning("Safety check failed, escalating", student_id=student_id)
            return await self._handle_safety_issue(student_input, safety_result)

        # Step 2: Determine routing
        routing = await self._decide_routing(student_input, grade_level)

        # Step 3: Execute routing and get response
        if routing["action"] == "route_to_math":
            return await self._handle_math_routing(student_input, grade_level, routing)
        elif routing["action"] == "route_to_functional":
            return await self._handle_functional_routing(student_input, routing)
        else:
            return await self._handle_direct_response(student_input, conversation_context)

    async def _decide_routing(
        self,
        student_input: str,
        grade_level: str,
    ) -> dict[str, Any]:
        """
        Decide how to route the student input.

        Returns routing decision with:
        - action: one of route_to_math, route_to_functional, respond_directly
        - confidence: confidence in the decision
        - reasoning: why this routing was chosen
        """
        # Simple keyword-based routing for now
        # In production, this would use LLM classification

        math_keywords = [
            "สมการ", "คำนวณ", "บวก", "ลบ", "คูณ", "หาร",
            "เศษส่วน", "ทศนิยม", "พีชคณิต", "เรขาคณิต",
            "ตรีโกณมิติ", "แคลคูลัส", "log", "sin", "cos", "tan",
            "equation", "calculate", "solve", "find x", "derivative",
            "integral", "matrix", "vector", "probability", "statistics",
        ]

        student_lower = student_input.lower()

        # Check for math keywords
        is_math = any(kw.lower() in student_lower for kw in math_keywords)

        if is_math:
            return {
                "action": "route_to_math",
                "confidence": 0.85,
                "reasoning": "Math keywords detected",
                "category": "math",
            }

        # Check for curriculum/lesson keywords
        curriculum_keywords = [
            "หลักสูตร", "บทเรียน", "สอน", "อธิบาย",
            "curriculum", "lesson", "teach", "explain",
        ]

        is_curriculum = any(kw.lower() in student_lower for kw in curriculum_keywords)

        if is_curriculum:
            return {
                "action": "route_to_functional",
                "confidence": 0.75,
                "reasoning": "Curriculum keywords detected",
                "category": "curriculum",
            }

        # Default to direct response
        return {
            "action": "respond_directly",
            "confidence": 0.6,
            "reasoning": "No specialized routing detected",
            "category": "general",
        }

    async def _handle_math_routing(
        self,
        student_input: str,
        grade_level: str,
        routing: dict[str, Any],
    ) -> SupervisorResponse:
        """Handle routing to Math sub-agent."""
        result = await self._tools.route_to_math(
            student_input=student_input,
            grade_level=grade_level,
        )

        if not result.success:
            logger.error("Math routing failed, falling back to direct")
            return await self._handle_direct_response(student_input, None)

        # The math agent would return a full response
        # For now, we structure the routing decision
        return SupervisorResponse(
            draft_response="",  # Math agent generates this
            ui_resources=None,
            mastery_signal=None,
            next_action_hint="route_to_math",
            routing_decision={
                "routed_to": "math_agent",
                "original_input": student_input,
                "grade_level": grade_level,
                **routing,
            },
        )

    async def _handle_functional_routing(
        self,
        student_input: str,
        routing: dict[str, Any],
    ) -> SupervisorResponse:
        """Handle routing to functional handlers."""
        category = routing.get("category", "curriculum")

        result = await self._tools.route_to_functional(
            student_input=student_input,
            category=category,
        )

        if not result.success:
            logger.error("Functional routing failed, falling back to direct")
            return await self._handle_direct_response(student_input, None)

        return SupervisorResponse(
            draft_response="",
            ui_resources=None,
            mastery_signal=None,
            next_action_hint="route_to_functional",
            routing_decision={
                "routed_to": "functional",
                "category": category,
                **routing,
            },
        )

    async def _handle_direct_response(
        self,
        student_input: str,
        context: Optional[dict[str, Any]],
    ) -> SupervisorResponse:
        """Generate a direct Socratic response."""
        result = await self._tools.respond_directly(
            student_input=student_input,
            context=context,
        )

        if not result.success:
            logger.error("Direct response generation failed")
            return SupervisorResponse(
                draft_response="ขอโทษนะ มีปัญหาในการประมวลผล ลองถามใหม่ได้เลย",
                next_action_hint="respond_directly",
            )

        return SupervisorResponse(
            draft_response=result.data.get("draft_response", ""),
            next_action_hint="respond_directly",
        )

    async def _handle_safety_issue(
        self,
        student_input: str,
        safety_result: Any,
    ) -> SupervisorResponse:
        """Handle a safety check failure."""
        # Generate a safe fallback response
        return SupervisorResponse(
            draft_response="ขอบคุณที่ส่งข้อความ แต่เนื้อหานี้อาจไม่เหมาะสม ลองถามคำถามเกี่ยวกับการเรียนได้เลยนะ",
            next_action_hint="escalate",
            routing_decision={
                "action": "safety_blocked",
                "original_input": student_input,
                "safety_data": safety_result.data if safety_result.data else None,
            },
        )

    def get_system_prompt(self) -> str:
        """Get the system prompt for this agent."""
        return self._system_prompt

    def get_model_config(self) -> ModelConfig:
        """Get the model configuration for this agent."""
        return self._model


# Global singleton
_supervisor_agent: Optional[SupervisorAgent] = None


def get_supervisor_agent(mcp_manager: Any) -> SupervisorAgent:
    """Get the global SupervisorAgent instance."""
    global _supervisor_agent
    if _supervisor_agent is None:
        _supervisor_agent = SupervisorAgent(mcp_manager)
    return _supervisor_agent


async def create_supervisor_agent(mcp_manager: Any) -> SupervisorAgent:
    """Create and initialize a new SupervisorAgent."""
    return SupervisorAgent(mcp_manager)