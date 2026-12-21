"""Replay synthetic examples against the real routers and a disposable cluster."""
import json
from pathlib import Path

import pytest
from test_knowledge_flow import library
from shared.knowledge import worker

jsonschema = pytest.importorskip("jsonschema")


def test_documented_flow(library):
    client, dsn = library
    spec = json.loads((Path(__file__).resolve().parents[2] / "client/public/api-reference/openapi.json").read_text())
    validator = jsonschema.Draft202012Validator(spec, format_checker=jsonschema.FormatChecker())
    ids = {}

    def request(name):
        method, path, op = next((m, p, op) for p, methods in spec["paths"].items()
                                for m, op in methods.items() if op["operationId"] == name)
        params = {p["name"]: p["example"] for p in op["parameters"] if "example" in p and p["in"] == "query"}
        headers = {p["name"]: p["example"] for p in op["parameters"] if p["in"] == "header" and p["required"]}
        options = {}
        for mime, payload in op.get("requestBody", {}).get("content", {}).items():
            headers["content-type"] = mime
            options["json" if mime == "application/json" else "content"] = payload["example"]
        response = client.request(method, path.format(**ids).removeprefix("/api/v1/"), params=params, headers=headers, **options)
        assert response.is_success, (name, response.status_code, response.text)
        media = op["responses"][str(response.status_code)]["content"]["application/json"]
        validator.evolve(schema=media["schema"]).validate(response.json())
        return response.json()

    request("createCollection")
    request("listCollections")
    request("listModels")
    ids["cid"] = request("sendMessage")["conversation_id"]
    request("listConversations")
    request("getConversation")
    request("archiveConversation")
    reservation = request("reserveUpload")
    ids.update(document=reservation["document_id"], version=reservation["version_id"])
    request("uploadContent")
    ids["job"] = request("getDocument")["versions"][0]["job_id"]
    request("getJob")
    request("cancelJob")
    request("retryJob")
    assert worker.run_one(dsn)
    request("listDocuments")
    request("getDocument")
    assert request("previewVersion")
    assert request("suggestPassages")["results"]
    assert request("searchDocuments")["data"]["results"]
    request("reprocessVersion")
    # Finish the new job before this fixture's private object directory goes away.
    assert worker.run_one(dsn)
    assert request("getJob")["state"] == "succeeded"
