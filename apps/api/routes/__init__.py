"""API routes package for kidpen.space."""

from .auth import router as auth_router
from .curriculum import router as curriculum_router
from .chat import router as chat_router
from .student import router as student_router
from .consent import router as consent_router
from .parent import router as parent_router
from .teacher import router as teacher_router

__all__ = [
    "auth_router",
    "curriculum_router",
    "chat_router",
    "student_router",
    "consent_router",
    "parent_router",
    "teacher_router",
]