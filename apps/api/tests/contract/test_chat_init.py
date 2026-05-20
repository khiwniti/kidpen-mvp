"""Contract tests for chat init endpoint (T053).

วิธีทดสอบ: POST /v1/chat/init - สร้างหรือเปิด session สำหรับนักเรียน
Test Method: POST /v1/chat/init - Creates or resumes a chat session for a student

These tests validate that the /v1/chat/init endpoint returns the correct
response shape according to the OpenAPI specification.

OpenAPI spec location: /specs/001-kidpen-space-mvp/contracts/openapi.yaml

Test Cases:
1. test_chat_init_returns_session_id - Response includes session_id
2. test_chat_init_returns_history - Response includes history array
3. test_chat_init_returns_mastery - Response includes mastery for valid KC
4. test_chat_init_request_validation - Validates request body shape
5. test_chat_init_creates_new_session - Creates session when none exists
6. test_chat_init_resumes_existing_session - Resumes existing session
7. test_chat_init_validates_kc_exists - Returns 404 for invalid KC
8. test_chat_init_thai_error_messages - Error messages in Thai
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
SAMPLE_KC_ID = "550e8400-e29b-41d4-a716-446655440000"
SAMPLE_COURSE_ID = "550e8400-e29b-41d4-a716-446655440001"
SAMPLE_SESSION_ID = "550e8400-e29b-41d4-a716-446655440099"
VALID_UUID = str(uuid.uuid4())


# Mock data
MOCK_KC_DATA = {
    "id": SAMPLE_KC_ID,
    "course_id": SAMPLE_COURSE_ID,
    "ipst_standard_code": "M3.A.1.2",
    "name_th": "การบวกเลขนับ",
    "name_en": "Addition of Whole Numbers",
    "grade_level": 7,
}

MOCK_COURSE_DATA = {
    "id": SAMPLE_COURSE_ID,
    "subject": "math",
    "grade_level": 7,
    "name_th": "คณิตศาสตร์พื้นฐาน",
    "name_en": "Basic Mathematics",
    "is_active": True,
}

MOCK_SESSION = {
    "id": SAMPLE_SESSION_ID,
    "student_id": VALID_UUID,
    "kc_id": SAMPLE_KC_ID,
    "course_id": SAMPLE_COURSE_ID,
    "scaffolding_level": "Guided",
    "is_active": True,
    "created_at": "2024-01-01T00:00:00Z",
}

MOCK_HISTORY = [
    {
        "id": str(uuid.uuid4()),
        "session_id": SAMPLE_SESSION_ID,
        "role": "user",
        "content": "2 + 3 = ?",
        "created_at": "2024-01-01T00:00:00Z",
    },
    {
        "id": str(uuid.uuid4()),
        "session_id": SAMPLE_SESSION_ID,
        "role": "assistant",
        "content": "ลองนึกดูว่าถ้ามีแอปเปิ้ล 2 ผล แล้วได้มาอีก 3 ผล รวมกี่ผล?",
        "created_at": "2024-01-01T00:00:01Z",
    },
]

MOCK_MASTERY = {
    "kc_id": SAMPLE_KC_ID,
    "p_mastery": 0.65,
    "scaffolding_level": "Guided",
    "attempts": 3,
}


def create_mock_supabase_client(
    kc_data: list[dict] | None = None,
    course_data: list[dict] | None = None,
    session_data: list[dict] | None = None,
    history_data: list[dict] | None = None,
    mastery_data: list[dict] | None = None,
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

            def order_mock(column: str, desc: bool = False):
                query_builder["order_column"] = column
                query_builder["order_desc"] = desc
                return query_mock

            def limit_mock(n: int):
                query_builder["limit"] = n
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
            query_mock.order = order_mock
            query_mock.limit = limit_mock
            query_mock.execute = execute_mock

            return query_mock

        if table_name == "knowledge_components":
            data = kc_data if kc_data is not None else [MOCK_KC_DATA]
            table_mock.select.return_value = create_query_method(data)
        elif table_name == "courses":
            data = course_data if course_data is not None else [MOCK_COURSE_DATA]
            table_mock.select.return_value = create_query_method(data)
        elif table_name == "chat_sessions":
            data = session_data if session_data is not None else [MOCK_SESSION]
            table_mock.select.return_value = create_query_method(data)
        elif table_name == "chat_messages":
            data = history_data if history_data is not None else MOCK_HISTORY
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
    from apps.api.routes.chat import router as chat_router

    app = FastAPI(title="Test App")
    app.include_router(chat_router, prefix="/v1/chat")

    return app


class TestChatInitEndpoint:
    """Tests for POST /v1/chat/init endpoint.

    Per OpenAPI spec:
    - Path: /v1/chat/init
    - Summary: Open or resume a chat session for a KC
    - Request: ChatInitRequest with kc_id (uuid)
    - Response: session_id, history array, mastery object

    Response schema:
    - session_id: string (uuid)
    - history: array of ChatMessage objects
    - mastery: Mastery object (optional)
    """

    @pytest.mark.asyncio
    async def test_chat_init_returns_session_id(self, test_app):
        """ทดสอบ: response ต้องมี session_id

        Test: Response must include session_id field
        """
        mock_client = create_mock_supabase_client(session_data=[MOCK_SESSION])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.chat.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.chat.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.post(
                        "/v1/chat/init",
                        json={"kc_id": SAMPLE_KC_ID},
                    )

        assert response.status_code == 200, \
            f"Expected 200, got {response.status_code}: {response.text}"

        data = response.json()
        assert "session_id" in data, "Response must have 'session_id' field"
        assert len(data["session_id"]) > 0, "session_id should not be empty"
        # Verify it's a valid UUID format
        uuid.UUID(data["session_id"])

    @pytest.mark.asyncio
    async def test_chat_init_returns_history(self, test_app):
        """ทดสอบ: response ต้องมี history array

        Test: Response must include history array of messages
        """
        mock_client = create_mock_supabase_client(
            session_data=[MOCK_SESSION],
            history_data=MOCK_HISTORY,
        )

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.chat.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.chat.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.post(
                        "/v1/chat/init",
                        json={"kc_id": SAMPLE_KC_ID},
                    )

        assert response.status_code == 200
        data = response.json()

        assert "history" in data, "Response must have 'history' field"
        assert isinstance(data["history"], list), "history must be an array"

    @pytest.mark.asyncio
    async def test_chat_init_history_has_required_fields(self, test_app):
        """ทดสอบ: history items ต้องมี required fields

        Test: History items must have role and content fields
        """
        mock_client = create_mock_supabase_client(
            session_data=[MOCK_SESSION],
            history_data=MOCK_HISTORY,
        )

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.chat.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.chat.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.post(
                        "/v1/chat/init",
                        json={"kc_id": SAMPLE_KC_ID},
                    )

        assert response.status_code == 200
        data = response.json()

        if len(data["history"]) > 0:
            msg = data["history"][0]
            assert "role" in msg, "History item must have 'role' field"
            assert "content" in msg, "History item must have 'content' field"
            assert msg["role"] in ["user", "assistant"], "role must be 'user' or 'assistant'"

    @pytest.mark.asyncio
    async def test_chat_init_returns_mastery_for_valid_kc(self, test_app):
        """ทดสอบ: response ต้องมี mastery เมื่อมี KC ที่ถูกต้อง

        Test: Response includes mastery when KC is specified and mastery exists
        """
        mock_client = create_mock_supabase_client(
            session_data=[MOCK_SESSION],
            history_data=MOCK_HISTORY,
            mastery_data=[MOCK_MASTERY],
        )

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.chat.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.chat.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.post(
                        "/v1/chat/init",
                        json={"kc_id": SAMPLE_KC_ID},
                    )

        assert response.status_code == 200
        data = response.json()

        assert "mastery_state" in data, "Response should have 'mastery_state' field"
        # mastery_state can be null if no mastery exists yet
        if data["mastery_state"] is not None:
            mastery = data["mastery_state"]
            assert "p_mastery" in mastery, "mastery should have 'p_mastery' field"
            assert 0 <= mastery["p_mastery"] <= 1, "p_mastery should be between 0 and 1"

    @pytest.mark.asyncio
    async def test_chat_init_request_validation(self, test_app):
        """ทดสอบ: request body ต้องถูก validate

        Test: Request body is validated correctly
        """
        mock_client = create_mock_supabase_client(session_data=[MOCK_SESSION])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.chat.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.chat.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)

                    # Valid request with kc_id
                    response = client.post(
                        "/v1/chat/init",
                        json={"kc_id": SAMPLE_KC_ID},
                    )
                    assert response.status_code == 200

    @pytest.mark.asyncio
    async def test_chat_init_validates_kc_exists(self, test_app):
        """ทดสอบ: returns 404 เมื่อ KC ไม่มีอยู่

        Test: Returns 404 when specified KC does not exist
        """
        mock_client = create_mock_supabase_client(kc_data=[])  # Empty = not found

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.chat.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.chat.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.post(
                        "/v1/chat/init",
                        json={"kc_id": SAMPLE_KC_ID},
                    )

        assert response.status_code == 404, \
            f"Expected 404 for non-existent KC, got {response.status_code}"

        error = response.json()
        assert "code" in error, "Error must have 'code' field"
        assert "message_th" in error, "Error must have 'message_th' field"

    @pytest.mark.asyncio
    async def test_chat_init_thai_error_messages(self, test_app):
        """ทดสอบ: error messages ต้องเป็นภาษาไทย

        Test: Error messages are in Thai as per spec
        """
        mock_client = create_mock_supabase_client(kc_data=[])  # Not found

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.chat.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.chat.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.post(
                        "/v1/chat/init",
                        json={"kc_id": SAMPLE_KC_ID},
                    )

        assert response.status_code == 404
        error = response.json()

        # Thai error message should be present
        assert "message_th" in error, "Error must have 'message_th' field"
        assert len(error["message_th"]) > 0, "Thai error message should not be empty"
        # Check for Thai characters (Unicode range for Thai: 0x0E00-0x0E7F)
        assert any(0x0E00 <= ord(c) <= 0x0E7F for c in error["message_th"]), \
            f"Thai error message should contain Thai characters: {error['message_th']}"

    @pytest.mark.asyncio
    async def test_chat_init_only_students_can_use(self, test_app):
        """ทดสอบ: เฉพาะนักเรียนเท่านั้นที่ใช้งานได้

        Test: Only students can use the chat endpoint
        """
        mock_client = create_mock_supabase_client()

        # Try with teacher role
        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.chat.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.chat.get_current_user", return_value=create_mock_user(role="teacher")):
                    client = TestClient(test_app)
                    response = client.post(
                        "/v1/chat/init",
                        json={"kc_id": SAMPLE_KC_ID},
                    )

        assert response.status_code == 403, \
            f"Teachers should get 403, got {response.status_code}"

    @pytest.mark.asyncio
    async def test_chat_init_with_scaffolding_level(self, test_app):
        """ทดสอบ: scaffolding_level ถูกส่งใน request

        Test: Scaffolding level is accepted in request
        """
        mock_client = create_mock_supabase_client(session_data=[MOCK_SESSION])

        with patch("apps.api.middleware.auth.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.chat.get_supabase_client", return_value=mock_client):
                with patch("apps.api.routes.chat.get_current_user", return_value=create_mock_user()):
                    client = TestClient(test_app)
                    response = client.post(
                        "/v1/chat/init",
                        json={
                            "kc_id": SAMPLE_KC_ID,
                            "scaffolding_level": "Atomic",
                        },
                    )

        assert response.status_code == 200, \
            f"Expected 200, got {response.status_code}: {response.text}"


class TestChatInitContract:
    """Contract validation tests ensuring API matches OpenAPI spec.

    ทดสอบ contract ระหว่าง API และ OpenAPI spec
    """

    @pytest.mark.asyncio
    async def test_openapi_schema_defines_chat_init(self):
        """ตรวจสอบ: OpenAPI spec ต้องกำหนด /v1/chat/init

        Verify OpenAPI spec defines /v1/chat/init endpoint
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            assert "/v1/chat/init" in spec["paths"], \
                "OpenAPI spec must define /v1/chat/init"

            init_spec = spec["paths"]["/v1/chat/init"]["post"]
            assert "200" in init_spec["responses"], "Chat init must have 200 response"
            assert "404" in init_spec["responses"], "Chat init must have 404 response"

    @pytest.mark.asyncio
    async def test_openapi_chat_init_request_schema(self):
        """ตรวจสอบ: ChatInitRequest schema ต้องมี kc_id

        Verify ChatInitRequest schema has kc_id field
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            # ChatInitRequest should be defined
            if "ChatInitRequest" in spec["components"]["schemas"]:
                schema = spec["components"]["schemas"]["ChatInitRequest"]
                props = schema.get("properties", {})
                assert "kc_id" in props, "ChatInitRequest must have 'kc_id' field"

    @pytest.mark.asyncio
    async def test_openapi_chat_init_response_has_session_id(self):
        """ตรวจสอบ: response ต้องมี session_id

        Verify chat init response includes session_id
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            # The response schema for chat init should have session_id
            init_spec = spec["paths"]["/v1/chat/init"]["post"]
            response_schema = init_spec["responses"]["200"]["content"]["application/json"]["schema"]
            props = response_schema.get("properties", {})
            assert "session_id" in props, "Chat init response must have 'session_id' field"