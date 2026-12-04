"""Integration test for Reasoning REST API endpoint.
"""

import pytest


@pytest.mark.asyncio
async def test_reason_endpoint_returns_grounded_response(async_client, monkeypatch):
    key = "reasoning-test-service-credential-0001"
    monkeypatch.setenv("AXIOS_SERVICE_KEY_REASONING", key)
    payload = {
        "query": "What is the suction pressure for Pump P-101A monitored by Pressure Transmitter PT-101?",
        "allow_external_knowledge": False,
        "evidence": [
            {
                "evidence_id": "fixture-1",
                "content": "The suction pressure for Pump P-101A monitored by Pressure Transmitter PT-101 is 150 PSI.",
                "knowledge_priority": "PRIORITY_1_ENTERPRISE",
                "source_name": "PND-4012_PUMP_STATION_PID.pdf",
                "relevance_score": 0.98,
            }
        ],
    }

    response = await async_client.post(
        "/api/v1/reason", json=payload, headers={"x-axios-service": key}
    )
    assert response.status_code == 200
    data = response.json()["data"]

    assert data["user_query"] == payload["query"]
    assert "150 PSI" in data["grounded_answer"]
    assert data["evaluation"]["grounding_score"] > 0
    assert data["evaluation"]["faithfulness_score"] == 1.0
    assert len(data["citations"]) > 0
    assert data["citations"][0]["source_name"] == "PND-4012_PUMP_STATION_PID.pdf"
