"""
MCP (Model Context Protocol) Manager for Kidpen.

Registers 9 MCP services that provide tools to the agents:
1. Math Validator - Validates mathematical answers
2. RAG Curriculum - Fetches curriculum knowledge
3. Thai NLP - Thai language processing
4. Lesson Generator - Generates lesson content
5. BKT Mastery - Bayesian Knowledge Tracing for mastery tracking
6. Safety Moderation - Content safety checking
7. Code Runner - Executes Python code safely
8. Analytics - Usage analytics
9. IPST Curriculum - Thailand curriculum data
"""

from dataclasses import dataclass, field
from typing import Any, Optional
import structlog

logger = structlog.get_logger()


@dataclass
class MCPTool:
    """Represents a single tool from an MCP service."""
    name: str
    description: str
    input_schema: dict[str, Any]
    service_name: str


@dataclass
class MCPService:
    """Represents an MCP service endpoint."""
    name: str
    endpoint: str
    description: str
    tools: list[MCPTool] = field(default_factory=list)
    is_enabled: bool = True

    def __post_init__(self) -> None:
        self._client: Optional[Any] = None

    async def initialize(self) -> None:
        """Initialize connection to the MCP service."""
        try:
            from fastmcp import Client as FastMCPClient
            self._client = FastMCPClient(self.endpoint)
            async with self._client:
                mcp_tools = await self._client.list_tools()
                for tool in mcp_tools:
                    self.tools.append(MCPTool(
                        name=tool.name,
                        description=tool.description or f"Tool {tool.name}",
                        input_schema=getattr(tool, "inputSchema", {}),
                        service_name=self.name,
                    ))
            logger.info(f"Initialized MCP service: {self.name} with {len(self.tools)} tools")
        except Exception as e:
            logger.error(f"Failed to initialize MCP service {self.name}: {e}")
            self.is_enabled = False

    def get_tool(self, tool_name: str) -> Optional[MCPTool]:
        """Get a specific tool by name."""
        for tool in self.tools:
            if tool.name == tool_name:
                return tool
        return None

    def get_tool_names(self) -> list[str]:
        """Get all tool names from this service."""
        return [tool.name for tool in self.tools]


class MCPManager:
    """
    Manages MCP service connections and tool access.

    Registers 9 MCP services that agents can use:
    - math_validator: Validates math answers
    - rag_curriculum: Curriculum knowledge retrieval
    - thai_nlp: Thai language processing
    - lesson_gen: Lesson content generation
    - pybkt_mastery: Mastery tracking
    - safety_mod: Content safety
    - code_runner: Safe code execution
    - analytics: Usage analytics
    - ipst_curriculum: Thailand curriculum data
    """

    def __init__(self) -> None:
        self._services: dict[str, MCPService] = {}
        self._initialized = False

    def register_service(
        self,
        name: str,
        endpoint: str,
        description: str,
    ) -> None:
        """Register an MCP service."""
        service = MCPService(
            name=name,
            endpoint=endpoint,
            description=description,
        )
        self._services[name] = service
        logger.debug(f"Registered MCP service: {name} at {endpoint}")

    async def initialize(self) -> None:
        """Initialize all registered MCP services."""
        if self._initialized:
            return

        for name, service in self._services.items():
            await service.initialize()

        self._initialized = True
        logger.info(f"MCP Manager initialized with {len(self._services)} services")

    def get_service(self, name: str) -> Optional[MCPService]:
        """Get a service by name."""
        return self._services.get(name)

    def get_all_tools(self) -> list[MCPTool]:
        """Get all tools from all enabled services."""
        tools: list[MCPTool] = []
        for service in self._services.values():
            if service.is_enabled:
                tools.extend(service.tools)
        return tools

    def get_tool(self, tool_name: str) -> Optional[MCPTool]:
        """Find a specific tool across all services."""
        for service in self._services.values():
            if service.is_enabled:
                tool = service.get_tool(tool_name)
                if tool:
                    return tool
        return None

    def get_tools_by_category(self, category: str) -> list[MCPTool]:
        """
        Get tools by category/tag.

        Categories:
        - math: Math-related tools
        - curriculum: Curriculum retrieval
        - safety: Safety checking
        - generation: Content generation
        - tracking: Mastery tracking
        """
        category_map = {
            "math": ["math_validator", "code_runner"],
            "curriculum": ["rag_curriculum", "ipst_curriculum"],
            "safety": ["safety_mod"],
            "generation": ["lesson_gen"],
            "tracking": ["pybkt_mastery"],
            "analytics": ["analytics"],
            "language": ["thai_nlp"],
        }

        service_names = category_map.get(category, [])
        tools: list[MCPTool] = []

        for service_name in service_names:
            service = self._services.get(service_name)
            if service and service.is_enabled:
                tools.extend(service.tools)

        return tools

    def get_service_status(self) -> dict[str, dict[str, Any]]:
        """Get status of all services."""
        return {
            name: {
                "name": service.name,
                "endpoint": service.endpoint,
                "description": service.description,
                "is_enabled": service.is_enabled,
                "tool_count": len(service.tools),
                "tools": service.get_tool_names(),
            }
            for name, service in self._services.items()
        }


# Global singleton instance
_mcp_manager: Optional[MCPManager] = None


def get_mcp_manager() -> MCPManager:
    """Get the global MCP Manager instance."""
    global _mcp_manager
    if _mcp_manager is None:
        _mcp_manager = MCPManager()
        # Register 9 MCP services
        _register_mcp_services(_mcp_manager)
    return _mcp_manager


def _register_mcp_services(manager: MCPManager) -> None:
    """Register all 9 MCP services."""
    # 1. Math Validator Service
    manager.register_service(
        name="math_validator",
        endpoint="http://localhost:8001/mcp",
        description="Validates mathematical answers and provides step-by-step feedback",
    )

    # 2. RAG Curriculum Service
    manager.register_service(
        name="rag_curriculum",
        endpoint="http://localhost:8002/mcp",
        description="Retrieves curriculum knowledge and learning materials",
    )

    # 3. Thai NLP Service
    manager.register_service(
        name="thai_nlp",
        endpoint="http://localhost:8003/mcp",
        description="Thai language processing and transliteration",
    )

    # 4. Lesson Generator Service
    manager.register_service(
        name="lesson_gen",
        endpoint="http://localhost:8004/mcp",
        description="Generates lesson content and practice problems",
    )

    # 5. BKT Mastery Service
    manager.register_service(
        name="pybkt_mastery",
        endpoint="http://localhost:8005/mcp",
        description="Bayesian Knowledge Tracing for student mastery tracking",
    )

    # 6. Safety Moderation Service
    manager.register_service(
        name="safety_mod",
        endpoint="http://localhost:8006/mcp",
        description="Content safety and PII detection",
    )

    # 7. Code Runner Service
    manager.register_service(
        name="code_runner",
        endpoint="http://localhost:8007/mcp",
        description="Safe Python code execution for math problems",
    )

    # 8. Analytics Service
    manager.register_service(
        name="analytics",
        endpoint="http://localhost:8008/mcp",
        description="Usage analytics and learning metrics",
    )

    # 9. IPST Curriculum Service
    manager.register_service(
        name="ipst_curriculum",
        endpoint="http://localhost:8009/mcp",
        description="Thailand curriculum data and standards (IPST)",
    )


async def initialize_mcp_manager() -> MCPManager:
    """Initialize and return the MCP Manager."""
    manager = get_mcp_manager()
    await manager.initialize()
    return manager