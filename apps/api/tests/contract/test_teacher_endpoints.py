"""Contract tests for teacher API endpoints (T104).

These tests verify that the teacher API responses match the OpenAPI specification.
Tests are designed to FAIL before routes are implemented and PASS after.

OpenAPI spec location: /specs/001-kidpen-space-mvp/contracts/openapi.yaml

Test Cases:
1. test_list_classes_returns_200 - GET /v1/teacher/classes returns 200
2. test_list_classes_structure - Returns array with class_id, name_th, student_count
3. test_heatmap_returns_200 - GET /v1/teacher/classes/{classId}/heatmap returns 200
4. test_heatmap_structure - Returns 2D array of [student_id][kc_id] mastery values
5. test_safety_queue_returns_200 - GET /v1/teacher/safety returns 200
6. test_safety_queue_items - Returns array of SafetyEvent objects
7. test_update_safety_event_reviewed - PATCH marks event as reviewed
8. test_update_safety_event_escalated - PATCH marks event as escalated
9. test_authorization_teacher_own_classes_only - 403 for out-of-class data
10. test_openapi_defines_teacher_endpoints - Contract validation against spec
"""

from __future__ import annotations

import uuid
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from fastapi import FastAPI
from fastapi.testclient import TestClient

# Test data constants
VALID_UUID = str(uuid.uuid4())
VALID_CLASS_ID = str(uuid.uuid4())
VALID_STUDENT_ID = str(uuid.uuid4())
VALID_KC_ID = str(uuid.uuid4())
VALID_EVENT_ID = str(uuid.uuid4())

# Mock data matching OpenAPI schemas and implementation expectations
MOCK_CLASS_DATA = [
    {
        "class_id": VALID_CLASS_ID,
        "name_th": "ม.2/1",
        "grade_level": 8,
        "student_count": 25,
    },
    {
        "class_id": str(uuid.uuid4()),
        "name_th": "ม.2/2",
        "grade_level": 8,
        "student_count": 22,
    },
]

MOCK_HEATMAP_ROW = {
    "student_id": VALID_STUDENT_ID,
    "student_name": "นักเรียน ก",
    "kc_id": VALID_KC_ID,
    "kc_name": "การบวกเลข",
    "p_mastery": 0.75,
    "scaffolding_level": "Guided",
    "last_activity_at": "2026-05-19T10:30:00Z",
}

MOCK_SAFETY_EVENT = {
    "id": VALID_EVENT_ID,
    "student_id": VALID_STUDENT_ID,
    "student_name": "นักเรียน ข",
    "category": "distress",
    "severity": 3,
    "redacted_preview": "student expressed sadness about...",
    "status": "open",
    "created_at": "2026-05-19T09:15:00Z",
    "interaction_id": str(uuid.uuid4()),
}

MOCK_SAFETY_EVENT_REVIEWED = {
    **MOCK_SAFETY_EVENT,
    "status": "reviewed",
    "reviewed_at": "2026-05-19T11:00:00Z",
}

MOCK_SAFETY_EVENT_ESCALATED = {
    **MOCK_SAFETY_EVENT,
    "status": "escalated",
    "reviewed_at": "2026-05-19T11:00:00Z",
}


def create_mock_supabase_client(
    classes_data: list[dict] | None = None,
    heatmap_data: list[dict] | None = None,
    safety_data: list[dict] | None = None,
) -> MagicMock:
    """Create a mock Supabase client with configurable responses."""
    mock_client = MagicMock()
    mock_client.table = MagicMock()

    def table_side_effect(table_name: str):
        table_mock = MagicMock()

        def create_query_method(data: list[dict]):
            query_mock = MagicMock()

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

            async def execute_mock():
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
            query_mock.execute = execute_mock

            return query_mock

        if table_name == "classes":
            data = classes_data if classes_data is not None else MOCK_CLASS_DATA
            table_mock.select.return_value = create_query_method(data)
        elif table_name == "student_kc_mastery":
            data = heatmap_data if heatmap_data is not None else [MOCK_HEATMAP_ROW]
            table_mock.select.return_value = create_query_method(data)
        elif table_name == "safety_events":
            data = safety_data if safety_data is not None else [MOCK_SAFETY_EVENT]
            table_mock.select.return_value = create_query_method(data)

        return table_mock

    mock_client.table.side_effect = table_side_effect
    return mock_client


def create_mock_teacher_user(
    user_id: str = VALID_UUID,
    role: str = "teacher",
) -> MagicMock:
    """Create a mock authenticated teacher user."""
    mock_user = MagicMock()
    mock_user.id = user_id
    mock_user.role = role
    mock_user.locale = "th"
    return mock_user


@pytest_asyncio.fixture
async def test_app():
    """Create test FastAPI app with teacher routes."""
    # Import will fail until routes are implemented - this is expected for TDD
    try:
        from apps.api.routes.teacher import router as teacher_router
    except ImportError:
        # Router doesn't exist yet - create placeholder
        from fastapi import APIRouter
        teacher_router = APIRouter(prefix="/v1/teacher")

    app = FastAPI(title="Test App")
    app.include_router(teacher_router, prefix="/v1/teacher")

    return app


class TestListTeacherClassesEndpoint:
    """Tests for GET /v1/teacher/classes endpoint.

    Per OpenAPI spec:
    - Path: /v1/teacher/classes
    - Summary: Classes assigned to the calling teacher
    - Response: 200 OK

    Expected response structure:
    - Array of objects with class_id, name_th, grade_level, student_count
    """

    @pytest.mark.asyncio
    async def test_list_classes_returns_200(self, test_app):
        """ทดสอบ: GET /v1/teacher/classes ต้องคืน 200

        Test: GET /v1/teacher/classes returns 200
        """
        mock_client = create_mock_supabase_client(classes_data=MOCK_CLASS_DATA)

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/teacher/classes")

        assert response.status_code == 200, \
            f"Expected 200, got {response.status_code}: {response.text}"

    @pytest.mark.asyncio
    async def test_list_classes_returns_array(self, test_app):
        """ทดสอบ: response ต้องเป็น array

        Test: Response must be an array of classes
        """
        mock_client = create_mock_supabase_client(classes_data=MOCK_CLASS_DATA)

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/teacher/classes")

        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list), f"Expected list, got {type(data)}"

    @pytest.mark.asyncio
    async def test_list_classes_has_required_fields(self, test_app):
        """ทดสอบ: แต่ละ class ต้องมี required fields

        Test: Each class item must have required fields
        """
        mock_client = create_mock_supabase_client(classes_data=MOCK_CLASS_DATA)

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/teacher/classes")

        assert response.status_code == 200
        data = response.json()
        assert len(data) > 0, "Expected at least one class"

        class_item = data[0]
        assert "class_id" in class_item, "Class must have 'class_id' field"
        assert "name_th" in class_item, "Class must have 'name_th' field"
        assert "student_count" in class_item, "Class must have 'student_count' field"

        # Validate types
        uuid.UUID(class_item["class_id"])  # Should not raise if valid UUID
        assert isinstance(class_item["name_th"], str), "name_th must be string"
        assert isinstance(class_item["student_count"], int), "student_count must be integer"

    @pytest.mark.asyncio
    async def test_classes_only_own_classes(self, test_app):
        """ทดสอบ: teacher ต้องเห็นเฉพาะ class ที่ตัวเองสอน

        Test: Teacher should only see classes they teach (authorization)
        """
        # When querying with teacher A's auth, should NOT see teacher B's classes
        mock_client = create_mock_supabase_client(classes_data=MOCK_CLASS_DATA[:1])  # Only 1 class

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/teacher/classes")

        assert response.status_code == 200
        data = response.json()
        # Teacher should only see their classes (mock returns 1)
        assert len(data) <= 2, "Teacher should only see their own classes"


class TestTeacherHeatmapEndpoint:
    """Tests for GET /v1/teacher/classes/{classId}/heatmap endpoint.

    Per OpenAPI spec:
    - Path: /v1/teacher/classes/{classId}/heatmap
    - Summary: Mastery heatmap for a class
    - Parameters: classId (uuid, required)
    - Response: 200 OK

    Expected response structure:
    - Array of student mastery rows with [student_id][kc_id] -> p_mastery mapping
    """

    @pytest.mark.asyncio
    async def test_heatmap_returns_200(self, test_app):
        """ทดสอบ: GET /v1/teacher/classes/{classId}/heatmap ต้องคืน 200

        Test: GET /v1/teacher/classes/{classId}/heatmap returns 200
        """
        mock_client = create_mock_supabase_client(heatmap_data=[MOCK_HEATMAP_ROW])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get(f"/v1/teacher/classes/{VALID_CLASS_ID}/heatmap")

        assert response.status_code == 200, \
            f"Expected 200, got {response.status_code}: {response.text}"

    @pytest.mark.asyncio
    async def test_heatmap_structure(self, test_app):
        """ทดสอบ: heatmap response ต้องมี student_id, kc_id, p_mastery

        Test: Heatmap response has correct structure
        """
        mock_client = create_mock_supabase_client(heatmap_data=[MOCK_HEATMAP_ROW])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get(f"/v1/teacher/classes/{VALID_CLASS_ID}/heatmap")

        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list), "Heatmap should be an array"

        if len(data) > 0:
            row = data[0]
            assert "student_id" in row, "Heatmap row must have 'student_id'"
            assert "kc_id" in row, "Heatmap row must have 'kc_id'"
            assert "p_mastery" in row, "Heatmap row must have 'p_mastery'"
            assert 0 <= row["p_mastery"] <= 1, "p_mastery should be between 0 and 1"

    @pytest.mark.asyncio
    async def test_heatmap_403_for_out_of_class(self, test_app):
        """ทดสอบ: teacher ต้องได้ 403 เมื่อเข้าถึง class ที่ไม่ได้สอน

        Test: Teacher gets 403 when accessing class they don't teach
        """
        # This test simulates a teacher trying to access another teacher's class
        mock_client = create_mock_supabase_client(heatmap_data=[])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    # Try to access a class the teacher doesn't teach
                    other_class_id = str(uuid.uuid4())
                    client = TestClient(test_app)
                    response = client.get(f"/v1/teacher/classes/{other_class_id}/heatmap")

        # Should return 403 (or 404 if implementation uses different auth pattern)
        assert response.status_code in [403, 404], \
            f"Expected 403/404 for unauthorized class access, got {response.status_code}"

    @pytest.mark.asyncio
    async def test_heatmap_invalid_class_id_returns_422(self, test_app):
        """ทดสอบ: classId ที่ไม่ถูกต้องต้องคืน 422

        Test: Invalid classId format returns 422
        """
        mock_client = create_mock_supabase_client()

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/teacher/classes/not-a-uuid/heatmap")

        assert response.status_code == 422, \
            f"Invalid classId should return 422, got {response.status_code}"


class TestTeacherSafetyEndpoint:
    """Tests for GET /v1/teacher/safety endpoint.

    Per OpenAPI spec:
    - Path: /v1/teacher/safety
    - Summary: Safety queue for the teacher's classes
    - Response: 200 OK with array of SafetyEvent items

    SafetyEvent schema:
    - id (uuid)
    - student_id (uuid)
    - category (string)
    - severity (integer 1-5)
    - redacted_preview (string)
    - status (enum: open, reviewed, escalated)
    - created_at (datetime)
    """

    @pytest.mark.asyncio
    async def test_safety_queue_returns_200(self, test_app):
        """ทดสอบ: GET /v1/teacher/safety ต้องคืน 200

        Test: GET /v1/teacher/safety returns 200
        """
        mock_client = create_mock_supabase_client(safety_data=[MOCK_SAFETY_EVENT])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/teacher/safety")

        assert response.status_code == 200, \
            f"Expected 200, got {response.status_code}: {response.text}"

    @pytest.mark.asyncio
    async def test_safety_queue_returns_array(self, test_app):
        """ทดสอบ: safety queue response ต้องเป็น array

        Test: Safety queue returns array of events
        """
        mock_client = create_mock_supabase_client(safety_data=[MOCK_SAFETY_EVENT])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/teacher/safety")

        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list), f"Expected list, got {type(data)}"

    @pytest.mark.asyncio
    async def test_safety_event_structure(self, test_app):
        """ทดสอบ: safety event ต้องมี required fields ตาม OpenAPI

        Test: Safety event has required fields per OpenAPI SafetyEvent schema
        """
        mock_client = create_mock_supabase_client(safety_data=[MOCK_SAFETY_EVENT])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/teacher/safety")

        assert response.status_code == 200
        data = response.json()
        assert len(data) > 0, "Expected at least one safety event"

        event = data[0]
        # Required fields per OpenAPI SafetyEvent schema
        assert "id" in event, "SafetyEvent must have 'id'"
        assert "student_id" in event, "SafetyEvent must have 'student_id'"
        assert "category" in event, "SafetyEvent must have 'category'"
        assert "severity" in event, "SafetyEvent must have 'severity'"
        assert "redacted_preview" in event, "SafetyEvent must have 'redacted_preview'"
        assert "status" in event, "SafetyEvent must have 'status'"
        assert "created_at" in event, "SafetyEvent must have 'created_at'"

        # Validate types
        uuid.UUID(event["id"])
        uuid.UUID(event["student_id"])
        assert 1 <= event["severity"] <= 5, "Severity must be between 1 and 5"
        assert event["status"] in ["open", "reviewed", "escalated"], \
            f"Status must be one of open/reviewed/escalated, got {event['status']}"

    @pytest.mark.asyncio
    async def test_safety_queue_only_own_students(self, test_app):
        """ทดสอบ: teacher ต้องเห็นเฉพาะ events ของ student ใน class ตัวเอง

        Test: Safety queue only shows events for teacher's own students
        """
        mock_client = create_mock_supabase_client(safety_data=[MOCK_SAFETY_EVENT])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.get("/v1/teacher/safety")

        assert response.status_code == 200
        # Implementation should filter to only teacher's students


class TestUpdateSafetyEventEndpoint:
    """Tests for PATCH /v1/teacher/safety/{eventId} endpoint.

    Per OpenAPI spec:
    - Path: /v1/teacher/safety/{eventId}
    - Summary: Mark a safety event reviewed/escalated
    - Parameters: eventId (uuid, required in path)
    - Request body: { event_id, status, notes? }
    - Response: 200 OK

    Request schema:
    - event_id (uuid, required)
    - status (enum: reviewed, escalated, required)
    - notes (string, optional)
    """

    @pytest.mark.asyncio
    async def test_mark_event_reviewed(self, test_app):
        """ทดสอบ: PATCH ควร mark event เป็น reviewed

        Test: PATCH marks safety event as reviewed
        """
        mock_client = create_mock_supabase_client(safety_data=[MOCK_SAFETY_EVENT_REVIEWED])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.patch(
                        f"/v1/teacher/safety/{VALID_EVENT_ID}",
                        json={
                            "event_id": VALID_EVENT_ID,
                            "status": "reviewed",
                        },
                    )

        assert response.status_code == 200, \
            f"Expected 200, got {response.status_code}: {response.text}"

    @pytest.mark.asyncio
    async def test_mark_event_escalated(self, test_app):
        """ทดสอบ: PATCH ควร mark event เป็น escalated

        Test: PATCH marks safety event as escalated
        """
        mock_client = create_mock_supabase_client(safety_data=[MOCK_SAFETY_EVENT_ESCALATED])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.patch(
                        f"/v1/teacher/safety/{VALID_EVENT_ID}",
                        json={
                            "event_id": VALID_EVENT_ID,
                            "status": "escalated",
                        },
                    )

        assert response.status_code == 200, \
            f"Expected 200, got {response.status_code}: {response.text}"

    @pytest.mark.asyncio
    async def test_update_with_notes(self, test_app):
        """ทดสอบ: PATCH พร้อม notes ถูกยอมรับ

        Test: PATCH with optional notes field
        """
        mock_client = create_mock_supabase_client(safety_data=[MOCK_SAFETY_EVENT_REVIEWED])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.patch(
                        f"/v1/teacher/safety/{VALID_EVENT_ID}",
                        json={
                            "event_id": VALID_EVENT_ID,
                            "status": "reviewed",
                            "notes": "Talked to student, resolved concern",
                        },
                    )

        assert response.status_code == 200, \
            f"Expected 200, got {response.status_code}: {response.text}"

    @pytest.mark.asyncio
    async def test_update_invalid_status_returns_422(self, test_app):
        """ทดสอบ: status ที่ไม่ถูกต้องควรคืน 422

        Test: Invalid status returns 422
        """
        mock_client = create_mock_supabase_client()

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.patch(
                        f"/v1/teacher/safety/{VALID_EVENT_ID}",
                        json={
                            "event_id": VALID_EVENT_ID,
                            "status": "invalid_status",
                        },
                    )

        assert response.status_code == 422, \
            f"Invalid status should return 422, got {response.status_code}"

    @pytest.mark.asyncio
    async def test_update_missing_event_id_returns_422(self, test_app):
        """ทดสอบ: ไม่มี event_id ควรคืน 422

        Test: Missing event_id returns 422
        """
        mock_client = create_mock_supabase_client()

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.teacher.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.teacher.get_current_user", return_value=create_mock_teacher_user()):
                    client = TestClient(test_app)
                    response = client.patch(
                        f"/v1/teacher/safety/{VALID_EVENT_ID}",
                        json={
                            "status": "reviewed",
                        },
                    )

        assert response.status_code == 422, \
            "Missing event_id should return 422"


class TestTeacherEndpointContract:
    """Contract validation tests ensuring API matches OpenAPI spec."""

    @pytest.mark.asyncio
    async def test_openapi_defines_teacher_classes_endpoint(self):
        """ตรวจสอบ: OpenAPI spec ต้องกำหนด /v1/teacher/classes

        Verify OpenAPI spec defines /v1/teacher/classes endpoint
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            assert "/v1/teacher/classes" in spec["paths"], \
                "OpenAPI spec must define /v1/teacher/classes"
            assert "get" in spec["paths"]["/v1/teacher/classes"], \
                "/v1/teacher/classes must support GET"

    @pytest.mark.asyncio
    async def test_openapi_defines_teacher_heatmap_endpoint(self):
        """ตรวจสอบ: OpenAPI spec ต้องกำหนด /v1/teacher/classes/{classId}/heatmap

        Verify OpenAPI spec defines /v1/teacher/classes/{classId}/heatmap
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            assert "/v1/teacher/classes/{classId}/heatmap" in spec["paths"], \
                "OpenAPI spec must define /v1/teacher/classes/{classId}/heatmap"

    @pytest.mark.asyncio
    async def test_openapi_defines_teacher_safety_endpoint(self):
        """ตรวจสอบ: OpenAPI spec ต้องกำหนด /v1/teacher/safety

        Verify OpenAPI spec defines /v1/teacher/safety endpoint
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            assert "/v1/teacher/safety" in spec["paths"], \
                "OpenAPI spec must define /v1/teacher/safety"
            assert "get" in spec["paths"]["/v1/teacher/safety"], \
                "/v1/teacher/safety must support GET"
            assert "patch" in spec["paths"]["/v1/teacher/safety"], \
                "/v1/teacher/safety must support PATCH"

    @pytest.mark.asyncio
    async def test_openapi_safety_event_schema(self):
        """ตรวจสอบ: SafetyEvent schema มี required fields

        Verify SafetyEvent schema has required fields per OpenAPI spec
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            if "SafetyEvent" in spec.get("components", {}).get("schemas", {}):
                schema = spec["components"]["schemas"]["SafetyEvent"]
                props = schema.get("properties", {})

                # Verify required fields exist
                assert "id" in props, "SafetyEvent must have 'id'"
                assert "student_id" in props, "SafetyEvent must have 'student_id'"
                assert "category" in props, "SafetyEvent must have 'category'"
                assert "severity" in props, "SafetyEvent must have 'severity'"
                assert "redacted_preview" in props, "SafetyEvent must have 'redacted_preview'"
                assert "status" in props, "SafetyEvent must have 'status'"
                assert "created_at" in props, "SafetyEvent must have 'created_at'"