"""Contract tests for curriculum API endpoints.

These tests verify that the API responses match the OpenAPI specification.
Tests are designed to FAIL before routes are implemented and PASS after.

OpenAPI spec location: /specs/001-kidpen-space-mvp/contracts/openapi.yaml

Test Cases:
1. test_list_courses - Returns array of courses with subject, grade_level, name_th
2. test_get_kc_detail - Returns KC with lessons, quiz_items, prerequisites
3. test_get_missing_kc_returns_404 - Missing KC returns 404 with error shape
4. test_mastery_included - Course list includes student's mastery indicators
"""

from __future__ import annotations

import uuid
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from fastapi import FastAPI
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

# Test data constants
SAMPLE_KC_ID = "550e8400-e29b-41d4-a716-446655440000"
SAMPLE_COURSE_ID = "550e8400-e29b-41d4-a716-446655440001"
VALID_UUID = str(uuid.uuid4())


# Mock KC data matching OpenAPI KC schema and implementation
MOCK_KC_DATA = {
    "id": SAMPLE_KC_ID,
    "course_id": SAMPLE_COURSE_ID,
    "ipst_standard_code": "M3.A.1.2",
    "name_th": "การบวกเลขนับ",
    "name_en": "Addition of Whole Numbers",
    "description_th": "เรียนรู้การบวกเลขนับ",
    "description_en": "Learn addition of whole numbers",
    "grade_level": 7,
    "prerequisite_kc_ids": [],
    "bkt_params": {"prior": 0.3, "learn_rate": 0.1, "guess": 0.2, "slip": 0.1},
    "difficulty": 0.4,
}

MOCK_KC_WITH_PREREQ = {
    **MOCK_KC_DATA,
    "id": "550e8400-e29b-41d4-a716-446655440001",
    "prerequisite_kc_ids": [SAMPLE_KC_ID],
}

# Mock Course data (from CourseResponse in implementation)
MOCK_COURSE_DATA = {
    "id": SAMPLE_COURSE_ID,
    "subject": "math",
    "grade_level": 7,
    "name_th": "คณิตศาสตร์พื้นฐาน",
    "name_en": "Basic Mathematics",
    "is_active": True,
}

MOCK_COURSE_MATH = {
    "id": "550e8400-e29b-41d4-a716-446655440002",
    "subject": "math",
    "grade_level": 8,
    "name_th": "พีชคณิตเบื้องต้น",
    "name_en": "Introduction to Algebra",
    "is_active": True,
}

MOCK_LESSONS = [
    {
        "id": "550e8400-e29b-41d4-a716-446655440010",
        "kc_id": SAMPLE_KC_ID,
        "body_md": "# การบวกเลขนับ\n\nบทเรียนนี้...",
        "widget_refs": [{"type": "number_line", "id": "widget1"}],
        "version": 1,
    },
    {
        "id": "550e8400-e29b-41d4-a716-446655440011",
        "kc_id": SAMPLE_KC_ID,
        "body_md": "# แบบฝึกหัด\n\nฝึกบวกเลข...",
        "widget_refs": [],
        "version": 1,
    },
]

MOCK_QUIZ_ITEMS = [
    {
        "id": "550e8400-e29b-41d4-a716-446655440020",
        "kc_id": SAMPLE_KC_ID,
        "template": {"question": "2 + 3 = ?"},
        "answer_kind": "numeric",
        "difficulty": 0.3,
    },
    {
        "id": "550e8400-e29b-41d4-a716-446655440021",
        "kc_id": SAMPLE_KC_ID,
        "template": {"question": "5 + 7 = ?"},
        "answer_kind": "numeric",
        "difficulty": 0.5,
    },
]

MOCK_MASTERY = {
    "kc_id": SAMPLE_KC_ID,
    "p_mastery": 0.75,
    "scaffolding_level": "Challenge",
    "attempts": 3,
}


def create_mock_supabase_client(
    courses_data: list[dict] | None = None,
    kc_data: list[dict] | None = None,
    lessons_data: list[dict] | None = None,
    quiz_data: list[dict] | None = None,
    mastery_data: list[dict] | None = None,
) -> MagicMock:
    """Create a mock Supabase client with configurable responses."""
    mock_client = MagicMock()
    mock_client.table = MagicMock()

    def table_side_effect(table_name: str):
        table_mock = MagicMock()

        def create_query_method(data: list[dict]):
            query_mock = MagicMock()

            # Store query builder chain state
            query_builder = {
                "select_data": data,
                "filters": [],
            }

            def select_mock(columns: str):
                query_builder["select_columns"] = columns
                return query_mock

            def eq_mock(column: str, value: Any):
                query_builder["filters"].append({"column": column, "value": value, "op": "eq"})
                return query_mock

            def in_mock(column: str, values: list):
                query_builder["filters"].append({"column": column, "value": values, "op": "in"})
                return query_mock

            def order_mock(column: str, desc: bool = False):
                query_builder["order_column"] = column
                query_builder["order_desc"] = desc
                return query_mock

            async def execute_mock():
                # Apply filters
                result_data = query_builder["select_data"]
                for f in query_builder["filters"]:
                    if f["op"] == "eq":
                        result_data = [d for d in result_data if d.get(f["column"]) == f["value"]]
                    elif f["op"] == "in":
                        result_data = [d for d in result_data if d.get(f["column"]) in f["value"]]

                response = MagicMock()
                response.data = result_data
                return response

            query_mock.select = select_mock
            query_mock.eq = eq_mock
            query_mock.in_ = in_mock
            query_mock.order = order_mock
            query_mock.execute = execute_mock

            return query_mock

        if table_name == "knowledge_components":
            data = kc_data if kc_data is not None else [MOCK_KC_DATA]
            table_mock.select.return_value = create_query_method(data)
        elif table_name == "courses":
            data = courses_data if courses_data is not None else [MOCK_COURSE_DATA, MOCK_COURSE_MATH]
            table_mock.select.return_value = create_query_method(data)
        elif table_name == "lesson_templates":
            data = lessons_data if lessons_data is not None else MOCK_LESSONS
            table_mock.select.return_value = create_query_method(data)
        elif table_name == "quiz_items":
            data = quiz_data if quiz_data is not None else MOCK_QUIZ_ITEMS
            table_mock.select.return_value = create_query_method(data)
        elif table_name == "student_kc_mastery":
            data = mastery_data if mastery_data is not None else [MOCK_MASTERY]
            table_mock.select.return_value = create_query_method(data)

        return table_mock

    mock_client.table.side_effect = table_side_effect
    return mock_client


def create_mock_user(role: str = "student", grade_level: int = 7) -> MagicMock:
    """Create a mock authenticated user."""
    mock_user = MagicMock()
    mock_user.id = VALID_UUID
    mock_user.role = role
    mock_user.grade_level = grade_level
    mock_user.locale = "th"
    return mock_user


@pytest_asyncio.fixture
async def test_app():
    """Create test FastAPI app with mocked dependencies."""
    from apps.api.routes.curriculum import router as curriculum_router

    app = FastAPI(title="Test App")
    app.include_router(curriculum_router, prefix="/v1/curriculum")

    return app


@pytest_asyncio.fixture
async def async_client(test_app):
    """Create async HTTP client for testing."""
    transport = ASGITransport(app=test_app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


class TestListCoursesEndpoint:
    """Tests for GET /v1/curriculum/courses endpoint.

    Per OpenAPI spec and implementation:
    - Path: /v1/curriculum/courses
    - Summary: List courses for the caller's grade
    - Response: 200 with array of CourseResponse objects

    CourseResponse fields:
    - id (uuid)
    - subject (string)
    - grade_level (integer)
    - name_th (string)
    - name_en (string)
    - is_active (boolean)
    - mastery_summary (dict | null)
    """

    @pytest.mark.asyncio
    async def test_list_courses_returns_200(self, test_app):
        """Test that /v1/curriculum/courses returns 200."""
        # Override dependency
        mock_client = create_mock_supabase_client()

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/curriculum/courses")

        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"

    @pytest.mark.asyncio
    async def test_list_courses_returns_array(self, test_app):
        """Test that courses endpoint returns array of courses."""
        mock_client = create_mock_supabase_client()

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/curriculum/courses")

        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list), f"Expected list, got {type(data)}"

    @pytest.mark.asyncio
    async def test_list_courses_has_required_fields(self, test_app):
        """Test that course items have required fields per OpenAPI spec."""
        mock_client = create_mock_supabase_client()

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/curriculum/courses")

        assert response.status_code == 200
        data = response.json()
        assert len(data) > 0, "Expected at least one course"

        course = data[0]
        # Validate CourseResponse structure per OpenAPI/implementation
        assert "id" in course, "Course must have 'id' field"
        assert "subject" in course, "Course must have 'subject' field"
        assert "grade_level" in course, "Course must have 'grade_level' field"
        assert "name_th" in course, "Course must have 'name_th' field"
        assert "name_en" in course, "Course must have 'name_en' field"
        assert "is_active" in course, "Course must have 'is_active' field"

        # Validate types
        uuid.UUID(course["id"])  # Should not raise if valid UUID
        assert isinstance(course["subject"], str), "subject must be string"
        assert isinstance(course["grade_level"], int), "grade_level must be integer"
        assert isinstance(course["name_th"], str), "name_th must be string"
        assert isinstance(course["name_en"], str), "name_en must be string"
        assert isinstance(course["is_active"], bool), "is_active must be boolean"

    @pytest.mark.asyncio
    async def test_courses_includes_thai_language(self, test_app):
        """Test that courses response contains Thai language content."""
        mock_client = create_mock_supabase_client()

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/curriculum/courses")

        assert response.status_code == 200
        data = response.json()
        assert len(data) > 0, "Expected at least one course"

        course = data[0]
        assert "name_th" in course, "Course must have 'name_th' field"
        assert len(course["name_th"]) > 0, "Thai name should not be empty"
        # Check for Thai characters (Unicode range for Thai: 0x0E00-0x0E7F)
        assert any(0x0E00 <= ord(c) <= 0x0E7F for c in course["name_th"]), \
            f"Thai name '{course['name_th']}' should contain Thai characters"

    @pytest.mark.asyncio
    async def test_mastery_included(self, test_app):
        """Test that course list includes student's mastery indicators.

        Per implementation, for authenticated students the response should
        include mastery_summary with total_kcs, attempted, and avg_mastery.
        """
        mock_user = create_mock_user(role="student", grade_level=7)
        mock_client = create_mock_supabase_client(mastery_data=[MOCK_MASTERY])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=mock_user):
                    client = TestClient(test_app)
                    response = client.get("/v1/curriculum/courses")

        assert response.status_code == 200
        data = response.json()
        assert len(data) > 0, "Expected at least one course"

        course = data[0]
        # For students, mastery_summary should be present
        assert "mastery_summary" in course, "Course should have 'mastery_summary' field for students"
        if course["mastery_summary"] is not None:
            mastery = course["mastery_summary"]
            assert "total_kcs" in mastery, "mastery_summary should have 'total_kcs'"
            assert "attempted" in mastery, "mastery_summary should have 'attempted'"
            assert "avg_mastery" in mastery, "mastery_summary should have 'avg_mastery'"


class TestGetKCEndpoint:
    """Tests for GET /v1/curriculum/kcs/{kcId} endpoint.

    Per OpenAPI spec and implementation:
    - Path: /v1/curriculum/kcs/{kcId}
    - Summary: Fetch a Knowledge Component (with prerequisite-unlock state)
    - Parameters: kcId (uuid, required in path)
    - Response: 200 with KC object, 404 when not found

    KCResponse fields:
    - id (uuid)
    - course_id (uuid)
    - ipst_standard_code (string)
    - name_th (string)
    - name_en (string | null)
    - description_th (string | null)
    - description_en (string | null)
    - grade_level (integer)
    - prerequisite_kc_ids (array of uuid)
    - prerequisites (array of KCPrerequisite)
    - bkt_params (dict | null)
    - difficulty (float | null)
    - is_unlocked (boolean)
    - unlock_reason (string | null)
    - mastery (dict | null)
    - lessons (array of KCLesson)
    - quiz_items (array of QuizItem)
    """

    @pytest.mark.asyncio
    async def test_get_kc_detail_returns_200(self, test_app):
        """Test that getting valid KC returns 200."""
        mock_client = create_mock_supabase_client(
            kc_data=[MOCK_KC_DATA],
            lessons_data=MOCK_LESSONS,
            quiz_data=MOCK_QUIZ_ITEMS,
        )

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get(f"/v1/curriculum/kcs/{SAMPLE_KC_ID}")

        assert response.status_code == 200, \
            f"Expected 200 for valid KC, got {response.status_code}: {response.text}"

    @pytest.mark.asyncio
    async def test_get_kc_detail_structure(self, test_app):
        """Test that KC detail response has correct structure per implementation."""
        mock_client = create_mock_supabase_client(
            kc_data=[MOCK_KC_DATA],
            lessons_data=MOCK_LESSONS,
            quiz_data=MOCK_QUIZ_ITEMS,
        )

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get(f"/v1/curriculum/kcs/{SAMPLE_KC_ID}")

        assert response.status_code == 200
        kc = response.json()

        # Validate required KC fields per OpenAPI and implementation
        assert "id" in kc, "KC must have 'id' field"
        assert "course_id" in kc, "KC must have 'course_id' field"
        assert "ipst_standard_code" in kc, "KC must have 'ipst_standard_code' field"
        assert "name_th" in kc, "KC must have 'name_th' field"
        assert "name_en" in kc, "KC must have 'name_en' field"
        assert "grade_level" in kc, "KC must have 'grade_level' field"
        assert "prerequisite_kc_ids" in kc, "KC must have 'prerequisite_kc_ids' field"
        assert "is_unlocked" in kc, "KC must have 'is_unlocked' field"

        # Validate types
        uuid.UUID(kc["id"])  # Should not raise if valid UUID
        uuid.UUID(kc["course_id"])
        assert isinstance(kc["prerequisite_kc_ids"], list), "prerequisite_kc_ids must be array"
        assert isinstance(kc["is_unlocked"], bool), "is_unlocked must be boolean"

    @pytest.mark.asyncio
    async def test_get_kc_includes_lessons_and_quiz_items(self, test_app):
        """Test that KC detail includes lessons and quiz items per implementation."""
        mock_client = create_mock_supabase_client(
            kc_data=[MOCK_KC_DATA],
            lessons_data=MOCK_LESSONS,
            quiz_data=MOCK_QUIZ_ITEMS,
        )

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get(f"/v1/curriculum/kcs/{SAMPLE_KC_ID}")

        assert response.status_code == 200
        kc = response.json()

        # Per implementation, KC should include lessons and quiz_items
        assert "lessons" in kc, "KC must have 'lessons' field"
        assert "quiz_items" in kc, "KC must have 'quiz_items' field"

        assert isinstance(kc["lessons"], list), "lessons must be array"
        assert isinstance(kc["quiz_items"], list), "quiz_items must be array"

    @pytest.mark.asyncio
    async def test_get_kc_includes_prerequisites(self, test_app):
        """Test that KC detail includes prerequisites array."""
        mock_client = create_mock_supabase_client(
            kc_data=[MOCK_KC_WITH_PREREQ],
            lessons_data=MOCK_LESSONS,
            quiz_data=MOCK_QUIZ_ITEMS,
        )

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get(f"/v1/curriculum/kcs/{MOCK_KC_WITH_PREREQ['id']}")

        assert response.status_code == 200
        kc = response.json()

        assert "prerequisites" in kc, "KC must have 'prerequisites' field"
        assert isinstance(kc["prerequisites"], list), "prerequisites must be array"

    @pytest.mark.asyncio
    async def test_get_missing_kc_returns_404(self, test_app):
        """Test that getting non-existent KC returns 404 with error shape.

        Per OpenAPI spec, 404 should return Error schema with:
        - code (string)
        - message_th (string)
        - message_en (string | optional)
        """
        non_existent_id = "550e8400-e29b-41d4-a716-446655440999"
        mock_client = create_mock_supabase_client(kc_data=[])  # Empty = not found

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get(f"/v1/curriculum/kcs/{non_existent_id}")

        assert response.status_code == 404, \
            f"Expected 404 for non-existent KC, got {response.status_code}"

        error = response.json()
        assert "code" in error, "Error must have 'code' field"
        assert "message_th" in error, "Error must have 'message_th' field"

        # Thai error message should be present and contain Thai text
        assert len(error["message_th"]) > 0, "Thai error message should not be empty"
        # Check for Thai characters in error message
        assert any(0x0E00 <= ord(c) <= 0x0E7F for c in error["message_th"]), \
            f"Thai error message should contain Thai characters: {error['message_th']}"

    @pytest.mark.asyncio
    async def test_get_kc_with_thai_language_content(self, test_app):
        """Test that KC response contains Thai language in name."""
        mock_client = create_mock_supabase_client(
            kc_data=[MOCK_KC_DATA],
            lessons_data=MOCK_LESSONS,
            quiz_data=MOCK_QUIZ_ITEMS,
        )

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get(f"/v1/curriculum/kcs/{SAMPLE_KC_ID}")

        assert response.status_code == 200
        kc = response.json()

        assert "name_th" in kc, "KC must have 'name_th' field"
        assert len(kc["name_th"]) > 0, "Thai name should not be empty"
        # Check for Thai characters (Unicode range for Thai: 0x0E00-0x0E7F)
        assert any(0x0E00 <= ord(c) <= 0x0E7F for c in kc["name_th"]), \
            f"Thai name should contain Thai characters: {kc['name_th']}"

    @pytest.mark.asyncio
    async def test_get_kc_invalid_uuid_returns_422(self, test_app):
        """Test that invalid UUID format returns 422."""
        mock_client = create_mock_supabase_client()

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.curriculum.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.curriculum.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/curriculum/kcs/not-a-uuid")

        # FastAPI validation error for invalid UUID
        assert response.status_code == 422, \
            f"Invalid UUID should return 422, got {response.status_code}"


class TestCurriculumEndpointContract:
    """Contract validation tests ensuring API matches OpenAPI spec."""

    @pytest.mark.asyncio
    async def test_openapi_schema_defines_courses_endpoint(self):
        """Verify OpenAPI spec defines /v1/curriculum/courses."""
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            assert "/v1/curriculum/courses" in spec["paths"], \
                "OpenAPI spec must define /v1/curriculum/courses"

            courses_spec = spec["paths"]["/v1/curriculum/courses"]["get"]
            assert courses_spec["responses"]["200"]["description"] == "OK"

    @pytest.mark.asyncio
    async def test_openapi_schema_defines_kcs_endpoint(self):
        """Verify OpenAPI spec defines /v1/curriculum/kcs/{kcId}."""
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            assert "/v1/curriculum/kcs/{kcId}" in spec["paths"], \
                "OpenAPI spec must define /v1/curriculum/kcs/{kcId}"

            kcs_spec = spec["paths"]["/v1/curriculum/kcs/{kcId}"]["get"]
            assert "200" in kcs_spec["responses"], "KC endpoint must have 200 response"
            assert "404" in kcs_spec["responses"], "KC endpoint must have 404 response"

            # Verify kcId parameter
            params = kcs_spec.get("parameters", [])
            kc_id_param = next((p for p in params if p["name"] == "kcId"), None)
            assert kc_id_param is not None, "KC endpoint must have kcId parameter"
            assert kc_id_param["in"] == "path"
            assert kc_id_param["required"] is True

    @pytest.mark.asyncio
    async def test_openapi_kc_schema_has_expected_fields(self):
        """Verify KC schema in OpenAPI has expected fields."""
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            kc_schema = spec["components"]["schemas"]["KC"]
            kc_properties = kc_schema.get("properties", {})

            # KC schema should have these fields (per spec)
            assert "id" in kc_properties, "KC schema must have 'id' field"
            assert "ipst_standard_code" in kc_properties, "KC schema must have 'ipst_standard_code' field"
            assert "name_th" in kc_properties, "KC schema must have 'name_th' field"
            assert "name_en" in kc_properties, "KC schema must have 'name_en' field"
            assert "prerequisite_kc_ids" in kc_properties, "KC schema must have 'prerequisite_kc_ids' field"
            assert "is_unlocked" in kc_properties, "KC schema must have 'is_unlocked' field"

    @pytest.mark.asyncio
    async def test_openapi_error_schema_has_required_fields(self):
        """Verify Error schema in OpenAPI has required fields."""
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            error_schema = spec["components"]["schemas"]["Error"]
            error_properties = error_schema.get("properties", {})
            error_required = error_schema.get("required", [])

            # Error schema should have code and message_th as required
            assert "code" in error_required, "Error schema must require 'code'"
            assert "message_th" in error_required, "Error schema must require 'message_th'"
            assert "code" in error_properties, "Error schema must have 'code' field"
            assert "message_th" in error_properties, "Error schema must have 'message_th' field"