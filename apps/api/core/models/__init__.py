"""Model Registry for LiteLLM Configuration."""

from dataclasses import dataclass
from enum import Enum
from typing import Optional
from apps.api.core.models.registry import ModelRegistry, ModelConfig

__all__ = ["ModelRegistry", "ModelConfig"]