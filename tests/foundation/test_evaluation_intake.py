from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from shared.auth.foundation import evaluation_intake


@pytest.fixture
def public_intake(monkeypatch):
    app = FastAPI()
    app.include_router(evaluation_intake.router, prefix="/api/v1")
    submissions = []

    @app.middleware("http")
    async def request_id(request, call_next):
        request.state.audit_id = "test-request"
        return await call_next(request)

    monkeypatch.setattr(
        evaluation_intake, "record", lambda _, details: submissions.append(details)
    )
    with TestClient(app) as client:
        yield client, submissions


def details():
    return {
        "full_name": "Sample Evaluator",
        "email": "evaluator@example.com",
        "phone": "+12025550123",
        "company_or_description": "Independent engineer",
        "email_consent": True,
    }


def test_intake_returns_empty_receipt_without_creating_session(public_intake):
    client, submissions = public_intake
    url = "/api/v1/forms/evaluation"
    for _ in range(2):
        response = client.post(url, json=details())
        assert response.status_code == 204
        assert not response.content
        assert "set-cookie" not in response.headers
    assert len(submissions) == 2
    assert submissions[0].contact_consent is False


@pytest.mark.parametrize(
    "change",
    [
        {"full_name": " "},
        {"email": "invalid"},
        {"phone": "not a phone number"},
        {"company_or_description": " "},
        {"email_consent": False},
        {"contact_consent": "yes"},
        {"user_id": "an identity field"},
    ],
)
def test_failed_submissions_do_not_write_or_echo_form_data(public_intake, change):
    client, submissions = public_intake
    response = client.post("/api/v1/forms/evaluation", json=details() | change)
    assert response.status_code == 422
    assert response.json() == {"detail": "Check the required evaluation form fields."}
    assert submissions == []


def test_intake_body_limit(public_intake):
    client, submissions = public_intake
    response = client.post("/api/v1/forms/evaluation", content=b"x" * 8193)
    assert response.status_code == 413
    assert submissions == []
