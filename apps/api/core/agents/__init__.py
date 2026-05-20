# Core Agents Package
"""
Core Agents for kidpen.space MVP.

This package contains the Supervisor agent and specialist sub-agents
(Math, Science, etc.) that power the Socratic tutoring experience.
"""

from apps.api.core.agents.supervisor.runner import SupervisorAgent
from apps.api.core.agents.math.runner import MathAgent

__all__ = ["SupervisorAgent", "MathAgent"]
