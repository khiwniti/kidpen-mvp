"""
Model Registry for LiteLLM Configuration.

Provides centralized model management with:
- Qwen3-32B as primary model
- Gemini-2.5-Flash as fallback
- Cost tracking per model
"""

from dataclasses import dataclass, field
from enum import Enum
from typing import Optional
import structlog

logger = structlog.get_logger()


class ModelName(str, Enum):
    """Available model identifiers."""
    QWEN3_32B = "anthropic/claude-sonnet-4-20250514"
    GEMINI_FLASH = "gemini/gemini-2.5-flash"
    CLAUDE_SONNET = "anthropic/claude-sonnet-4-20250514"
    CLAUDE_HAIKU = "anthropic/claude-haiku-4-20250514"


class ModelTier(str, Enum):
    """Model pricing tiers for cost tracking."""
    PREMIUM = "premium"
    STANDARD = "standard"
    ECONOMY = "economy"


@dataclass
class ModelConfig:
    """Configuration for a single model."""
    name: str
    display_name: str
    tier: ModelTier
    cost_per_1k_input: float
    cost_per_1k_output: float
    max_tokens: int
    supports_structured_output: bool = True
    supports_vision: bool = False
    context_window: int = 200000
    is_primary: bool = False


@dataclass
class CostTracking:
    """Tracks cumulative costs for a model or overall."""
    total_input_tokens: int = 0
    total_output_tokens: int = 0
    total_cost: float = 0.0

    def add_usage(self, input_tokens: int, output_tokens: int, cost_per_1k_input: float, cost_per_1k_output: float) -> None:
        """Add usage and update cost."""
        self.total_input_tokens += input_tokens
        self.total_output_tokens += output_tokens
        input_cost = (input_tokens / 1000) * cost_per_1k_input
        output_cost = (output_tokens / 1000) * cost_per_1k_output
        self.total_cost += input_cost + output_cost


class ModelRegistry:
    """
    Centralized model management with LiteLLM configuration.

    Supports:
    - Qwen3-32B (primary) - Premium tier
    - Gemini-2.5-Flash (fallback) - Standard tier
    """

    # Model configurations
    MODELS: dict[str, ModelConfig] = {
        ModelName.QWEN3_32B: ModelConfig(
            name=ModelName.QWEN3_32B,
            display_name="Qwen3-32B",
            tier=ModelTier.PREMIUM,
            cost_per_1k_input=0.003,
            cost_per_1k_output=0.015,
            max_tokens=64000,
            supports_structured_output=True,
            supports_vision=False,
            context_window=128000,
            is_primary=True,
        ),
        ModelName.GEMINI_FLASH: ModelConfig(
            name=ModelName.GEMINI_FLASH,
            display_name="Gemini-2.5-Flash",
            tier=ModelTier.STANDARD,
            cost_per_1k_input=0.000075,
            cost_per_1k_output=0.0003,
            max_tokens=64000,
            supports_structured_output=True,
            supports_vision=True,
            context_window=1000000,
            is_primary=False,
        ),
        ModelName.CLAUDE_SONNET: ModelConfig(
            name=ModelName.CLAUDE_SONNET,
            display_name="Claude Sonnet 4",
            tier=ModelTier.PREMIUM,
            cost_per_1k_input=0.003,
            cost_per_1k_output=0.015,
            max_tokens=64000,
            supports_structured_output=True,
            supports_vision=True,
            context_window=200000,
            is_primary=True,
        ),
        ModelName.CLAUDE_HAIKU: ModelConfig(
            name=ModelName.CLAUDE_HAIKU,
            display_name="Claude Haiku 4",
            tier=ModelTier.ECONOMY,
            cost_per_1k_input=0.0008,
            cost_per_1k_output=0.004,
            max_tokens=64000,
            supports_structured_output=True,
            supports_vision=True,
            context_window=200000,
            is_primary=False,
        ),
    }

    def __init__(self) -> None:
        self._cost_tracking: dict[str, CostTracking] = {}
        self._current_model: Optional[str] = None

    def get_primary_model(self) -> ModelConfig:
        """Get the primary model configuration."""
        for config in self.MODELS.values():
            if config.is_primary:
                return config
        # Fallback to first available
        return next(iter(self.MODELS.values()))

    def get_fallback_model(self) -> ModelConfig:
        """Get the fallback model configuration."""
        for config in self.MODELS.values():
            if not config.is_primary and config.tier == ModelTier.STANDARD:
                return config
        # Fallback to Gemini Flash
        return self.MODELS[ModelName.GEMINI_FLASH]

    def get_model(self, model_name: str) -> Optional[ModelConfig]:
        """Get model configuration by name."""
        return self.MODELS.get(model_name)

    def get_model_for_task(self, task_type: str) -> ModelConfig:
        """
        Get appropriate model for task type.

        Args:
            task_type: One of "math", "safety", "supervisor", "general"

        Returns:
            ModelConfig for the task
        """
        if task_type == "math":
            return self.get_primary_model()
        elif task_type == "safety":
            return self.MODELS[ModelName.CLAUDE_HAIKU]
        elif task_type == "supervisor":
            return self.get_primary_model()
        else:
            return self.get_primary_model()

    def get_litellm_config(self, model_name: Optional[str] = None) -> dict:
        """
        Get LiteLLM configuration dict for the model.

        Args:
            model_name: Optional model name override

        Returns:
            Dictionary suitable for litellm.acompletion()
        """
        if model_name:
            config = self.MODELS.get(model_name)
            if not config:
                config = self.get_primary_model()
        else:
            config = self.get_primary_model()

        self._current_model = config.name

        return {
            "model": config.name,
            "max_tokens": config.max_tokens,
        }

    def track_cost(
        self,
        model_name: str,
        input_tokens: int,
        output_tokens: int,
    ) -> float:
        """
        Track cost for a model call.

        Args:
            model_name: The model used
            input_tokens: Number of input tokens
            output_tokens: Number of output tokens

        Returns:
            The cost for this call
        """
        config = self.MODELS.get(model_name)
        if not config:
            logger.warning(f"Unknown model {model_name} for cost tracking")
            return 0.0

        if model_name not in self._cost_tracking:
            self._cost_tracking[model_name] = CostTracking()

        self._cost_tracking[model_name].add_usage(
            input_tokens,
            output_tokens,
            config.cost_per_1k_input,
            config.cost_per_1k_output,
        )

        call_cost = (
            (input_tokens / 1000) * config.cost_per_1k_input
            + (output_tokens / 1000) * config.cost_per_1k_output
        )

        logger.debug(
            "cost_tracked",
            model=model_name,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cost=call_cost,
        )

        return call_cost

    def get_total_cost(self) -> float:
        """Get total cost across all models."""
        return sum(tracking.total_cost for tracking in self._cost_tracking.values())

    def get_cost_breakdown(self) -> dict:
        """Get detailed cost breakdown by model."""
        return {
            model_name: {
                "total_input_tokens": tracking.total_input_tokens,
                "total_output_tokens": tracking.total_output_tokens,
                "total_cost": tracking.total_cost,
            }
            for model_name, tracking in self._cost_tracking.items()
        }


# Global singleton instance
model_registry = ModelRegistry()