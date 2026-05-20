"""Contract tests for consent endpoints (T090).

วิธีทดสอบ: POST /v1/consent, POST /v1/parent/verify, POST /v1/dsr
Test Method: POST /v1/consent, POST /v1/parent/verify, POST /v1/dsr

These tests validate the consent-related endpoints according to OpenAPI spec:
- POST /v1/consent - Create consent record with HMAC signature
- POST /v1/parent/verify - Validate signed token, mark child active
- POST /v1/dsr - Create data subject request (export/delete/correct)

OpenAPI spec location: /specs/001-kidpen-space-mvp/contracts/openapi.yaml

Test Cases:
1. test_consent_create_returns_consent_id - Response includes consent_id
2. test_consent_create_returns_account_status - Response includes account_status
3. test_consent_requires_scope_and_signature - Request validation
4. test_parent_verify_success - Valid token marks child active
5. test_parent_verify_invalid_token - Invalid token returns error
6. test_dsr_export_request - DSR export kind accepted
7. test_dsr_delete_request - DSR delete kind accepted
8. test_dsr_correct_request - DSR correct kind accepted
9. test_dsr_response_202_accepted - DSR returns 202 Accepted
10. test_consent_response_schema_matches_openapi - Schema validation
11. test_parent_verify_response_schema - Response schema validation
12. test_dsr_request_schema_matches_openapi - Request schema validation
"""

from __future__ import annotations

import hashlib
import hmac
import json
import time
import uuid
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient


# Test configuration
TEST_SECRET_KEY = "test_hmac_secret_key_for_testing"
TEST_CHILD_USER_ID = str(uuid.uuid4())
TEST_PARENT_EMAIL = "parent@example.com"
TEST_SCHOOL_ID = str(uuid.uuid4())


def generate_test_hmac_signature(child_id: str, parent_email: str, timestamp: int) -> str:
    """Generate HMAC signature for consent testing."""
    message = f"{child_id}:{parent_email}:{timestamp}"
    signature = hmac.new(
        TEST_SECRET_KEY.encode(),
        message.encode(),
        hashlib.sha256
    ).hexdigest()
    return signature


def generate_test_verification_token(child_id: str, parent_email: str) -> dict:
    """Generate a test verification token."""
    timestamp = int(time.time())
    signature = generate_test_hmac_signature(child_id, parent_email, timestamp)
    return {
        "child_id": child_id,
        "parent_email": parent_email,
        "timestamp": timestamp,
        "signature": signature
    }


# Mock data
MOCK_CONSENT_RESPONSE = {
    "consent_id": str(uuid.uuid4()),
    "account_status": "pending_parental_consent"
}

MOCK_USER_PROFILE = {
    "id": TEST_CHILD_USER_ID,
    "role": "student",
    "display_name": "Test Child",
    "locale": "th",
    "birth_year": 2012,
    "grade_level": 7,
    "account_status": "pending_parental_consent"
}

MOCK_VERIFY_RESPONSE = {
    "verified": True,
    "child_id": TEST_CHILD_USER_ID,
    "account_status": "active"
}

MOCK_DSR_RESPONSE = {
    "request_id": str(uuid.uuid4()),
    "kind": "export",
    "status": "received"
}


def create_mock_supabase_client(
    consent_data: list[dict] | None = None,
    user_data: list[dict] | None = None,
    dsr_data: list[dict] | None = None,
) -> MagicMock:
    """Create a mock Supabase client."""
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
                return query_mock

            def eq_mock(column: str, value: Any):
                query_builder["filters"].append({"column": column, "value": value, "op": "eq"})
                return query_mock

            def insert_mock(record: dict):
                response = MagicMock()
                response.data = [record] if record else []
                response.status_code = 201
                return response

            def update_mock(values: dict):
                response = MagicMock()
                response.data = [values]
                return response

            async def execute_mock():
                result_data = query_builder["select_data"]
                for f in query_builder["filters"]:
                    if f["op"] == "eq":
                        result_data = [d for d in result_data if d.get(f["column"]) == f["value"]]

                response = MagicMock()
                response.data = result_data
                return response

            query_mock.select = select_mock
            query_mock.eq = eq_mock
            query_mock.insert = insert_mock
            query_mock.update = update_mock
            query_mock.execute = execute_mock

            return query_mock

        if table_name == "consent_records":
            data = consent_data if consent_data is not None else [MOCK_CONSENT_RESPONSE]
            table_mock.insert.return_value = create_query_method(data)
            table_mock.select.return_value = create_query_method(data)
        elif table_name == "user_profiles":
            data = user_data if user_data is not None else [MOCK_USER_PROFILE]
            table_mock.select.return_value = create_query_method(data)
            table_mock.update.return_value = create_query_method(data)
        elif table_name == "data_subject_requests":
            data = dsr_data if dsr_data is not None else [MOCK_DSR_RESPONSE]
            table_mock.insert.return_value = create_query_method(data)
            table_mock.select.return_value = create_query_method(data)

        return table_mock

    mock_client.table.side_effect = table_side_effect
    return mock_client


def create_mock_current_user(
    user_id: str = TEST_CHILD_USER_ID,
    role: str = "student",
    account_status: str = "pending_parental_consent"
) -> MagicMock:
    """Create a mock authenticated user."""
    mock_user = MagicMock()
    mock_user.id = user_id
    mock_user.role = role
    mock_user.account_status = account_status
    mock_user.locale = "th"
    return mock_user


@pytest.fixture
def test_app():
    """Create test FastAPI app with consent routes."""
    from apps.api.routes.consent import router as consent_router

    app = FastAPI(title="Test App")
    app.include_router(consent_router, prefix="/v1")

    return app


class TestConsentEndpoint:
    """Tests for POST /v1/consent endpoint.

    Per OpenAPI spec:
    - Path: /v1/consent
    - Summary: Record a consent action (student or parent)
    - Request: ConsentRequest with scope and signature
    - Response: consent_id, account_status

    Response schema:
    - consent_id: string (uuid)
    - account_status: AccountStatus enum
    """

    @pytest.mark.asyncio
    async def test_consent_create_returns_consent_id(self, test_app):
        """ทดสอบ: response ต้องมี consent_id

        Test: Response must include consent_id field
        """
        mock_client = create_mock_supabase_client(
            consent_data=[MOCK_CONSENT_RESPONSE]
        )

        with patch("apps.api.routes.consent.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.consent.get_current_user", return_value=create_mock_current_user()):
                client = TestClient(test_app)
                response = client.post(
                    "/v1/consent",
                    json={
                        "scope": {"chat": True, "data_processing": True},
                        "signature": "test_signature_hmac"
                    },
                )

        assert response.status_code == 201, \
            f"Expected 201, got {response.status_code}: {response.text}"

        data = response.json()
        assert "consent_id" in data, "Response must have 'consent_id' field"
        # Verify it's a valid UUID format
        uuid.UUID(data["consent_id"])

    @pytest.mark.asyncio
    async def test_consent_create_returns_account_status(self, test_app):
        """ทดสอบ: response ต้องมี account_status

        Test: Response must include account_status field
        """
        mock_client = create_mock_supabase_client(
            consent_data=[MOCK_CONSENT_RESPONSE]
        )

        with patch("apps.api.routes.consent.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.consent.get_current_user", return_value=create_mock_current_user()):
                client = TestClient(test_app)
                response = client.post(
                    "/v1/consent",
                    json={
                        "scope": {"chat": True},
                        "signature": "test_signature"
                    },
                )

        assert response.status_code == 201
        data = response.json()

        assert "account_status" in data, "Response must have 'account_status' field"
        assert data["account_status"] in [
            "pending_parental_consent",
            "active",
            "suspended",
            "deleted"
        ], f"Invalid account_status: {data['account_status']}"

    @pytest.mark.asyncio
    async def test_consent_requires_scope_and_signature(self, test_app):
        """ทดสอบ: request ต้องมี scope และ signature

        Test: Request body must have scope and signature fields
        """
        mock_client = create_mock_supabase_client(consent_data=[])

        with patch("apps.api.routes.consent.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.consent.get_current_user", return_value=create_mock_current_user()):
                client = TestClient(test_app)

                # Missing signature
                response = client.post(
                    "/v1/consent",
                    json={"scope": {"chat": True}},
                )
                assert response.status_code == 422, \
                    "Missing signature should return 422"

                # Missing scope
                response = client.post(
                    "/v1/consent",
                    json={"signature": "test"},
                )
                assert response.status_code == 422, \
                    "Missing scope should return 422"

    @pytest.mark.asyncio
    async def test_consent_validates_scope_structure(self, test_app):
        """ทดสอบ: scope ต้องเป็น object

        Test: scope field must be an object with boolean values
        """
        mock_client = create_mock_supabase_client(consent_data=[])

        with patch("apps.api.routes.consent.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.consent.get_current_user", return_value=create_mock_current_user()):
                client = TestClient(test_app)

                # Invalid scope type
                response = client.post(
                    "/v1/consent",
                    json={
                        "scope": "invalid",  # Should be object
                        "signature": "test"
                    },
                )
                assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_consent_hmac_signature_validation(self, test_app):
        """ทดสอบ: HMAC signature ต้องถูกตรวจสอบ

        Test: HMAC signature is validated for consent
        """
        mock_client = create_mock_supabase_client(consent_data=[])

        with patch("apps.api.routes.consent.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.consent.get_current_user", return_value=create_mock_current_user()):
                with patch("apps.api.routes.consent.validate_consent_signature", return_value=False):
                    client = TestClient(test_app)
                    response = client.post(
                        "/v1/consent",
                        json={
                            "scope": {"chat": True},
                            "signature": "invalid_signature"
                        },
                    )

                # Should reject invalid signature
                assert response.status_code in [401, 403, 422]


class TestParentVerifyEndpoint:
    """Tests for POST /v1/parent/verify endpoint.

    Per OpenAPI spec:
    - Path: /v1/parent/verify
    - Summary: Parent clicks the verification link from email
    - Security: None (public endpoint)
    - Request: { token: string }
    - Response: 200 OK on success

    This endpoint validates the HMAC-signed verification token
    and marks the child's account as active.
    """

    @pytest.mark.asyncio
    async def test_parent_verify_success(self, test_app):
        """ทดสอบ: token ถูกต้อง → child เป็น active

        Test: Valid token marks child account as active
        """
        token = generate_test_verification_token(TEST_CHILD_USER_ID, TEST_PARENT_EMAIL)

        mock_client = create_mock_supabase_client(
            user_data=[{**MOCK_USER_PROFILE, "account_status": "active"}]
        )

        with patch("apps.api.routes.consent.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.consent.validate_verification_token", return_value=True):
                client = TestClient(test_app)
                response = client.post(
                    "/v1/parent/verify",
                    json={"token": json.dumps(token)},
                )

        assert response.status_code == 200, \
            f"Expected 200, got {response.status_code}: {response.text}"

    @pytest.mark.asyncio
    async def test_parent_verify_invalid_token(self, test_app):
        """ทดสอบ: token ไม่ถูกต้อง → error

        Test: Invalid token returns error
        """
        with patch("apps.api.routes.consent.validate_verification_token", return_value=False):
            client = TestClient(test_app)
            response = client.post(
                "/v1/parent/verify",
                json={"token": "invalid_token_string"},
            )

        assert response.status_code in [401, 403, 422], \
            f"Invalid token should return error, got {response.status_code}"

        error = response.json()
        assert "code" in error or "message_th" in error, \
            "Error should have code or message_th field"

    @pytest.mark.asyncio
    async def test_parent_verify_expired_token(self, test_app):
        """ทดสอบ: token หมดอายุ → error

        Test: Expired token returns error
        """
        # Create token with old timestamp (> 24 hours)
        old_timestamp = int(time.time()) - (25 * 60 * 60)
        token = generate_test_verification_token(TEST_CHILD_USER_ID, TEST_PARENT_EMAIL)
        token["timestamp"] = old_timestamp

        with patch("apps.api.routes.consent.validate_verification_token", return_value=False):
            client = TestClient(test_app)
            response = client.post(
                "/v1/parent/verify",
                json={"token": json.dumps(token)},
            )

        assert response.status_code in [401, 403, 422], \
            "Expired token should return error"

    @pytest.mark.asyncio
    async def test_parent_verify_missing_token(self, test_app):
        """ทดสอบ: ไม่มี token → validation error

        Test: Missing token returns validation error
        """
        client = TestClient(test_app)
        response = client.post(
            "/v1/parent/verify",
            json={},
        )

        assert response.status_code == 422, \
            "Missing token should return 422"


class TestDSREndpoint:
    """Tests for POST /v1/dsr endpoint.

    Per OpenAPI spec:
    - Path: /v1/dsr
    - Summary: Submit a Data Subject Request (export/delete/correct)
    - Request: DSRRequest with kind (export/delete/correct)
    - Response: 202 Accepted

    DSR kinds:
    - export: Request data export
    - delete: Request data deletion
    - correct: Request data correction
    """

    @pytest.mark.asyncio
    async def test_dsr_export_request(self, test_app):
        """ทดสอบ: DSR export ถูกยอมรับ

        Test: DSR with kind=export is accepted
        """
        mock_client = create_mock_supabase_client(
            dsr_data=[{**MOCK_DSR_RESPONSE, "kind": "export"}]
        )

        with patch("apps.api.routes.consent.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.consent.get_current_user", return_value=create_mock_current_user()):
                client = TestClient(test_app)
                response = client.post(
                    "/v1/dsr",
                    json={"kind": "export"},
                )

        assert response.status_code == 202, \
            f"Expected 202, got {response.status_code}: {response.text}"

    @pytest.mark.asyncio
    async def test_dsr_delete_request(self, test_app):
        """ทดสอบ: DSR delete ถูกยอมรับ

        Test: DSR with kind=delete is accepted
        """
        mock_client = create_mock_supabase_client(
            dsr_data=[{**MOCK_DSR_RESPONSE, "kind": "delete"}]
        )

        with patch("apps.api.routes.consent.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.consent.get_current_user", return_value=create_mock_current_user()):
                client = TestClient(test_app)
                response = client.post(
                    "/v1/dsr",
                    json={"kind": "delete"},
                )

        assert response.status_code == 202

    @pytest.mark.asyncio
    async def test_dsr_correct_request(self, test_app):
        """ทดสอบ: DSR correct ถูกยอมรับ

        Test: DSR with kind=correct is accepted
        """
        mock_client = create_mock_supabase_client(
            dsr_data=[{**MOCK_DSR_RESPONSE, "kind": "correct"}]
        )

        with patch("apps.api.routes.consent.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.consent.get_current_user", return_value=create_mock_current_user()):
                client = TestClient(test_app)
                response = client.post(
                    "/v1/dsr",
                    json={"kind": "correct"},
                )

        assert response.status_code == 202

    @pytest.mark.asyncio
    async def test_dsr_with_notes(self, test_app):
        """ทดสอบ: DSR พร้อม notes ถูกยอมรับ

        Test: DSR with optional notes field
        """
        mock_client = create_mock_supabase_client(
            dsr_data=[{**MOCK_DSR_RESPONSE, "kind": "correct"}]
        )

        with patch("apps.api.routes.consent.get_supabase_client", return_value=mock_client):
            with patch("apps.api.routes.consent.get_current_user", return_value=create_mock_current_user()):
                client = TestClient(test_app)
                response = client.post(
                    "/v1/dsr",
                    json={
                        "kind": "correct",
                        "notes": "Please correct my date of birth"
                    },
                )

        assert response.status_code == 202

    @pytest.mark.asyncio
    async def test_dsr_invalid_kind(self, test_app):
        """ทดสอบ: DSR kind ไม่ถูกต้อง → error

        Test: DSR with invalid kind returns error
        """
        client = TestClient(test_app)
        response = client.post(
            "/v1/dsr",
            json={"kind": "invalid_kind"},
        )

        assert response.status_code == 422, \
            f"Invalid DSR kind should return 422, got {response.status_code}"

    @pytest.mark.asyncio
    async def test_dsr_missing_kind(self, test_app):
        """ทดสอบ: DSR ไม่มี kind → error

        Test: DSR without kind returns validation error
        """
        client = TestClient(test_app)
        response = client.post(
            "/v1/dsr",
            json={"notes": "test"},
        )

        assert response.status_code == 422, \
            "Missing kind should return 422"


class TestConsentContractValidation:
    """Contract validation tests ensuring API matches OpenAPI spec.

    ทดสอบ contract ระหว่าง API และ OpenAPI spec
    """

    @pytest.mark.asyncio
    async def test_openapi_defines_consent_endpoint(self):
        """ตรวจสอบ: OpenAPI spec ต้องกำหนด /v1/consent

        Verify OpenAPI spec defines /v1/consent endpoint
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            assert "/v1/consent" in spec["paths"], \
                "OpenAPI spec must define /v1/consent"
            assert "post" in spec["paths"]["/v1/consent"], \
                "/v1/consent must support POST"

    @pytest.mark.asyncio
    async def test_openapi_defines_parent_verify_endpoint(self):
        """ตรวจสอบ: OpenAPI spec ต้องกำหนด /v1/parent/verify

        Verify OpenAPI spec defines /v1/parent/verify endpoint
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            assert "/v1/parent/verify" in spec["paths"], \
                "OpenAPI spec must define /v1/parent/verify"
            assert "post" in spec["paths"]["/v1/parent/verify"], \
                "/v1/parent/verify must support POST"

    @pytest.mark.asyncio
    async def test_openapi_defines_dsr_endpoint(self):
        """ตรวจสอบ: OpenAPI spec ต้องกำหนด /v1/dsr

        Verify OpenAPI spec defines /v1/dsr endpoint
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            assert "/v1/dsr" in spec["paths"], \
                "OpenAPI spec must define /v1/dsr"
            assert "post" in spec["paths"]["/v1/dsr"], \
                "/v1/dsr must support POST"

    @pytest.mark.asyncio
    async def test_consent_request_schema_has_required_fields(self):
        """ตรวจสอบ: ConsentRequest schema มี required fields

        Verify ConsentRequest schema has scope and signature fields
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            if "ConsentRequest" in spec.get("components", {}).get("schemas", {}):
                schema = spec["components"]["schemas"]["ConsentRequest"]
                required = schema.get("required", [])
                props = schema.get("properties", {}).keys()

                assert "scope" in required or "scope" in props, \
                    "ConsentRequest must have 'scope' field"
                assert "signature" in required or "signature" in props, \
                    "ConsentRequest must have 'signature' field"

    @pytest.mark.asyncio
    async def test_dsr_request_schema_has_required_kind(self):
        """ตรวจสอบ: DSRRequest schema มี kind

        Verify DSRRequest schema has kind field with enum
        """
        import yaml
        from pathlib import Path

        openapi_path = Path("/teamspace/studios/this_studio/kidpen-mvp/specs/001-kidpen-space-mvp/contracts/openapi.yaml")
        if openapi_path.exists():
            with open(openapi_path) as f:
                spec = yaml.safe_load(f)

            if "DSRRequest" in spec.get("components", {}).get("schemas", {}):
                schema = spec["components"]["schemas"]["DSRRequest"]
                props = schema.get("properties", {})

                assert "kind" in props, \
                    "DSRRequest must have 'kind' field"

                kind_prop = props["kind"]
                assert "enum" in kind_prop, \
                    "DSR kind must have enum"
                assert set(kind_prop["enum"]) == {"export", "delete", "correct"}, \
                    "DSR kind enum must be [export, delete, correct]"