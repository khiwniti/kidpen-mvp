# Math Sub-Agent Package
"""
Math Sub-Agent for kidpen.space MVP.

The Math sub-agent provides Socratic math tutoring with step-by-step
scaffolding and mastery tracking.
"""

from apps.api.core.agents.math.runner import MathAgent, get_math_agent

__all__ = ["MathAgent", "get_math_agent"]
