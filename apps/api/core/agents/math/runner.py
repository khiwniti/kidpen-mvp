"""
Math Sub-Agent Runner.

Specialized agent for mathematical reasoning and step-by-step scaffolding.
"""

from typing import Any, Optional
from dataclasses import dataclass
import structlog

from apps.api.core.models.registry import model_registry, ModelConfig
from apps.api.core.agents.math.tools import MathTools, create_math_tools

logger = structlog.get_logger()


@dataclass
class MathResponse:
    """Structured response from the Math sub-agent."""
    draft_response: str
    ui_resources: Optional[list[str]] = None
    mastery_signal: Optional[dict[str, Any]] = None
    next_action_hint: str = "provide_hint"


class MathAgent:
    """
    Math Sub-Agent - Specialist for mathematical reasoning.

    Responsibilities:
    - Validate mathematical answers
    - Generate step-by-step scaffolding
    - Check prerequisite knowledge
    - Return structured responses with UI resources
    """

    def __init__(
        self,
        mcp_manager: Any,
        system_prompt: Optional[str] = None,
        model_config: Optional[ModelConfig] = None,
    ) -> None:
        """
        Initialize the Math Agent.

        Args:
            mcp_manager: MCP Manager for tool access
            system_prompt: Optional custom system prompt
            model_config: Optional model configuration
        """
        self._mcp = mcp_manager
        self._tools = create_math_tools(mcp_manager)
        self._system_prompt = system_prompt or self._load_system_prompt()
        self._model = model_config or model_registry.get_primary_model()

        logger.info(
            "MathAgent initialized",
            model=self._model.display_name,
            tools_count=3,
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
            return "You are a helpful math tutor for Thai students."

    async def run(
        self,
        problem: str,
        student_id: str,
        grade_level: str,
        difficulty: str = "medium",
        student_work: Optional[str] = None,
    ) -> MathResponse:
        """
        Process a math problem and generate scaffolding.

        Args:
            problem: The math problem to solve
            student_id: Student identifier
            grade_level: Student's grade level
            difficulty: Problem difficulty (easy/medium/hard)
            student_work: Optional student attempt

        Returns:
            MathResponse with draft response and metadata
        """
        logger.info(
            "MathAgent processing problem",
            student_id=student_id,
            grade_level=grade_level,
            difficulty=difficulty,
            problem_preview=problem[:100],
        )

        # Step 1: Check prerequisites
        prerequisites_ok = await self._check_prerequisites(problem, student_id)
        if not prerequisites_ok:
            return await self._handle_prerequisite_gap(problem, grade_level)

        # Step 2: Generate steps
        steps_result = await self._tools.generate_steps(
            problem=problem,
            grade_level=grade_level,
            difficulty=difficulty,
            socratic_style=True,
        )

        if not steps_result.success:
            logger.error("Step generation failed")
            return MathResponse(
                draft_response="ขอโทษนะ มีปัญหาในการสร้างขั้นตอน ลองถามใหม่ได้เลย",
                next_action_hint="request_attempt",
            )

        # Step 3: If student provided work, validate it
        mastery_signal = None
        next_action = "provide_hint"

        if student_work:
            validation_result = await self._tools.validate_answer(
                problem=problem,
                student_answer=student_work,
            )

            if validation_result.success and validation_result.data:
                is_correct = validation_result.data.get("is_valid")
                if is_correct is True:
                    mastery_signal = {
                        "concept": self._extract_concept(problem),
                        "demonstrated": True,
                        "confidence": 0.8,
                        "prerequisites_met": True,
                    }
                    next_action = "advance_topic"
                elif is_correct is False:
                    next_action = "correct_mistake"
                else:
                    next_action = "provide_hint"

        # Step 4: Build the response
        draft_response = self._build_socratic_response(
            problem=problem,
            steps=steps_result.data.get("steps", []),
            student_work=student_work,
            next_action=next_action,
        )

        # Step 5: Generate UI resources
        ui_resources = self._generate_ui_resources(problem, steps_result.data)

        return MathResponse(
            draft_response=draft_response,
            ui_resources=ui_resources,
            mastery_signal=mastery_signal,
            next_action_hint=next_action,
        )

    async def _check_prerequisites(self, problem: str, student_id: str) -> bool:
        """Check if student has prerequisites for this problem."""
        concept = self._extract_concept(problem)

        result = await self._tools.check_prerequisites(
            target_topic=concept,
            student_id=student_id,
        )

        if not result.success:
            return True  # Assume OK if service unavailable

        return result.data.get("prerequisites_met", True)

    async def _handle_prerequisite_gap(
        self,
        problem: str,
        grade_level: str,
    ) -> MathResponse:
        """Handle missing prerequisites."""
        concept = self._extract_concept(problem)

        return MathResponse(
            draft_response=f"ก่อนที่เราจะไปถึงปัญหานี้ ลองดูพื้นฐานกันก่อนนะ... ปัญหานี้ต้องการความเข้าใจเรื่อง [prerequisite concept]",
            ui_resources=[f"prerequisite_lesson:{concept}"],
            mastery_signal=None,
            next_action_hint="teach_prerequisite",
        )

    def _extract_concept(self, problem: str) -> str:
        """Extract the mathematical concept from the problem."""
        # Simple keyword extraction
        problem_lower = problem.lower()

        concepts = {
            "quadratic": ["สมการกำลังสอง", "quadratic", "x^2", "ax²"],
            "linear": ["สมการเชิงเส้น", "linear", "ax + b"],
            "fractions": ["เศษส่วน", "fraction", "½"],
            "trigonometry": ["ตรีโกณมิติ", "trigonometry", "sin", "cos", "tan"],
            "calculus": ["แคลคูลัส", "calculus", "derivative", "integral"],
            "geometry": ["เรขาคณิต", "geometry", "พื้นที่", "area"],
        }

        for concept, keywords in concepts.items():
            if any(kw.lower() in problem_lower for kw in keywords):
                return concept

        return "general_math"

    def _build_socratic_response(
        self,
        problem: str,
        steps: list[dict[str, Any]],
        student_work: Optional[str],
        next_action: str,
    ) -> str:
        """Build the Socratic response from steps."""
        # In production, this would be generated by the LLM
        # For now, return a structured response

        response_parts = []

        # Opening
        response_parts.append("มาลองวิเคราะห์ปัญหานี้ด้วยกันนะ...")

        # Add steps with Socratic prompts
        for step in steps:
            response_parts.append(f"\n**ขั้นตอนที่ {step['step_number']}:** {step['instruction']}")
            response_parts.append(f"_คำถาม: {step['socratic_prompt']}_")

        # Add hint trigger
        response_parts.append("\n---\nลองทำดูก่อนนะ แล้วบอกได้เลยถ้าติดปัญหา")

        return "\n".join(response_parts)

    def _generate_ui_resources(
        self,
        problem: str,
        steps_data: dict[str, Any],
    ) -> list[str]:
        """Generate UI resource identifiers."""
        resources = []

        # Math canvas for the problem
        resources.append(f"math_canvas:{hash(problem) % 10000}")

        # Visual steps
        steps = steps_data.get("steps", [])
        for i, step in enumerate(steps):
            resources.append(f"visual_step:{i + 1}")

        # Practice quiz
        resources.append("practice_quiz:auto")

        return resources

    def get_system_prompt(self) -> str:
        """Get the system prompt for this agent."""
        return self._system_prompt

    def get_model_config(self) -> ModelConfig:
        """Get the model configuration for this agent."""
        return self._model


# Global singleton
_math_agent: Optional[MathAgent] = None


def get_math_agent(mcp_manager: Any) -> MathAgent:
    """Get the global MathAgent instance."""
    global _math_agent
    if _math_agent is None:
        _math_agent = MathAgent(mcp_manager)
    return _math_agent


async def create_math_agent(mcp_manager: Any) -> MathAgent:
    """Create and initialize a new MathAgent."""
    return MathAgent(mcp_manager)