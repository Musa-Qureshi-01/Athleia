import pytest


@pytest.mark.asyncio
async def test_private_handoff_preserves_source_lineage(async_client, monkeypatch):
    key = "a" * 48
    monkeypatch.setenv("AXIOS_SERVICE_KEY_REASONING", key)
    source = {
        "evidence_id": "chunk-6",
        "content": "The training pump is inspected monthly.",
        "knowledge_priority": "PRIORITY_1_ENTERPRISE",
        "source_name": "handover.txt",
        "document_id": "doc-6",
        "version_id": "version-6",
        "generation": "generation-6",
        "start_offset": 17,
        "page_number": 2,
    }
    body = {"query": "When is the training pump inspected?", "evidence": [source]}
    assert (await async_client.post("/api/v1/reason", json=body)).status_code == 403
    reply = await async_client.post(
        "/api/v1/reason",
        json=body,
        headers={"x-axios-service": key, "x-tenant-id": "test-tenant"},
    )
    assert reply.is_success, reply.text
    evidence = reply.json()["data"]["evidence_summary"]
    assert len(evidence) == 1
    assert all(evidence[0][k] == v for k, v in source.items())
