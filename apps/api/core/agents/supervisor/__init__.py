# Supervisor Agent Package
"""
Supervisor Agent for kidpen.space MVP.

The Supervisor orchestrates all student interactions, enforcing Socratic
methodology and routing to specialist sub-agents.
"""

from apps.api.core.agents.supervisor.runner import SupervisorAgent, get_supervisor_agent

__all__ = ["SupervisorAgent", "get_supervisor_agent"]
