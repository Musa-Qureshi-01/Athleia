import pytest
import asyncio
from fastapi.testclient import TestClient
from app.main import app
from app.core.config import settings
from app.repositories.assistant_repository import repository
from app.agent.workflow import workflow_engine

@pytest.fixture(autouse=True)
def init_test_db():
    asyncio.run(repository.init_db())

@pytest.fixture
def client(monkeypatch):
    key = "test-assistant-gateway-credential-only"
    monkeypatch.setenv("AXIOS_SERVICE_KEY_ASSISTANT", key)
    with TestClient(app, headers={
        "X-Axios-Service": key,
        "X-Principal-ID": "00000000-0000-4000-8000-000000000001",
        "X-Tenant-ID": "00000000-0000-4000-8000-000000000002",
    }) as test_client:
        yield test_client

def test_health_check(client):
    response = client.get(f"{settings.API_V1_STR}/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"

def test_list_models(client):
    response = client.get(f"{settings.API_V1_STR}/models")
    assert response.status_code == 200
    data = response.json()
    assert "available_models" in data
    assert len(data["available_models"]) > 0

def test_list_tools(client):
    response = client.get(f"{settings.API_V1_STR}/tools")
    assert response.status_code == 200
    data = response.json()
    assert "tools" in data
    assert len(data["tools"]) > 0

def test_sync_chat_completion(client, monkeypatch):
    async def fixture_workflow(state):
        state.formatted_final_answer = "Synthetic answer"
        return state

    monkeypatch.setattr(workflow_engine, "run", fixture_workflow)
    payload = {
        "message": "How do I troubleshoot cooling pump pressure drops?",
        "mode": "standard"
    }
    response = client.post(f"{settings.API_V1_STR}/chat", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "answer" in data
    assert "conversation_id" in data
    assert data["answer"] == "Synthetic answer"
