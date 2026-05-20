"""
Kidpen API - Core Agent System

Provides the Supervisor, Math sub-agent, and Safety Guard agents
for the Socratic AI tutor platform.
"""

from apps.api.core.agents.supervisor.runner import SupervisorAgent
from apps.api.core.agents.math.runner import MathAgent
from apps.api.core.agents.safety_guard.runner import SafetyGuardAgent
from apps.api.core.mcp.manager import MCPManager
from apps.api.core.models.registry import ModelRegistry, ModelConfig

__all__ = [
    "SupervisorAgent",
    "MathAgent",
    "SafetyGuardAgent",
    "MCPManager",
    "ModelRegistry",
    "ModelConfig",
]