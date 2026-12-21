"""Build the reviewed application subset, never a copy of the gateway document."""
import argparse
import json
import re
import sys
from pathlib import Path

from contracts import FIELDS, IDS, KEY, PARAMS, S, U, enum, operations, ref, schemas

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / "gateway")]
from app.main import app
from app.policy.authority import classify

OUTPUT = ROOT / "client/public/api-reference/openapi.json"
SOURCE = app.openapi()
TAGS = {
    "ingest/collections": "Collections",
    "ingest/documents": "Documents",
    "ingest/versions": "Documents",
    "ingest": "Ingestion",
    "retrieve": "Search",
    "assistant/models": "Assistant",
    "assistant/chat": "Assistant",
    "assistant": "Conversations",
    "data-intelligence": "Data intelligence",
    "voice": "Real-time voice",
}
APPS = {"ingestion": "documents", "assistant": "assistant", "retrieval": "search"}
ERRORS = {
    400: "Invalid organization or workspace selection.",
    401: "WorkOS session required",
    403: "Operation denied",
    404: "Resource unavailable",
    413: "Request exceeds size limit",
    429: "Rate limit reached",
    503: "Service temporarily unavailable",
}


def error(code, description):
    validation = code == 422
    schema = ref("Problem")
    example = {"detail": description}
    if validation:
        schema = {"anyOf": [schema, ref("HTTPValidationError")]}
    result = {"description": description, "content": {
        "application/json": {"schema": schema, "example": example}}}
    if code in (429, 503):
        result["headers"] = {"Retry-After": {
            "description": "Delay in seconds when supplied.", "schema": {"type": "integer"}}}
    return result


def header(name, description, schema=U, required=False, example=None):
    param = dict(name=name, description=description, schema=schema, required=required)
    param["in"] = "header"
    if example:
        param["example"] = example
    return param


def collect(node, target):
    if isinstance(node, list):
        for item in node:
            collect(item, target)
    if not isinstance(node, dict):
        return
    if node.get("$ref", "").startswith("#/components/schemas/"):
        key = node["$ref"].split("/")[-1]
        if key not in target:
            schema = schemas.get(key) or SOURCE["components"]["schemas"][key]
            target[key] = schema
            for field, value in schema.get("properties", {}).items():
                text = FIELDS.get(key + "." + field) or FIELDS.get(field)
                if text and key not in schemas:
                    value["description"] = text
            collect(schema, target)
    for value in node.values():
        collect(value, target)


def build():
    paths = {}
    components = {"schemas": {}, "securitySchemes": {
        "Session": {"type": "http", "scheme": "bearer", "bearerFormat": "JWT",
                    "description": "Existing WorkOS user session for the specified realm."},
        **{realm: {"type": "apiKey", "in": "cookie", "name": "__Host-axios_session_" + realm.lower(),
                   "description": "Browser-managed session. Cookie writes require an allowed Origin."}
           for realm in ["Organizational", "Evaluation"]},
    }, "responses": {str(k): error(k, v) for k, v in ERRORS.items()}}
    for method, path, name, summary, description, schema, example, body, extra in operations:
        raw = SOURCE["paths"][path][method.lower()]
        policy = classify(method, re.sub(r"\{[^}]+\}", KEY, path))
        assert policy and policy.realm in ("shared", "organizational") and policy.category in ("ai", "principal", "ingestion")
        application = policy.application or APPS[policy.service]
        assert application in ("documents", "search", "assistant", "data-intelligence")
        assert policy.permission in ("workspace.read", "query.run", "documents.upload")
        perms = [policy.permission] + (["workspace.read"] if application == "data-intelligence" else [])
        realms = ["organizational"] + (["evaluation"] if policy.realm == "shared" else [])
        params = raw.get("parameters", [])
        for p in params:
            key = p["name"]
            p["description"] = PARAMS[key]
            if key in IDS or key == "limit":
                p["example"] = IDS.get(key, 20)
        params.extend([
            header("X-Axios-Realm", "Must match the signed-in session.", enum(*realms), True, realms[0]),
            header("X-Workspace-Selection", "Tenant ID from your memberships. Defaults to the first eligible tenant."),
            header("X-Axios-Workspace", "Workspace ID within the selected tenant. Defaults to the first eligible workspace."),
        ])
        errors = {str(k): {"$ref": "#/components/responses/" + str(k)} for k in ERRORS}
        if "422" in raw["responses"]:
            errors["422"] = error(422, "Input failed validation.")
        if policy.category == "ai":
            params.append(header("Idempotency-Key", "Fresh UUID per intended request. Reuse is rejected.", U, True, KEY))
            errors.update({"400": error(400, "Idempotency-Key UUID required"), "409": error(409, "Request already admitted")})
        for label, text in extra.items():
            errors[label[1:]] = error(int(label[1:]), text)
        status, = [code for code in raw["responses"] if code.startswith("2")]
        success = {"description": {"200": "Success", "201": "Created", "202": "Accepted", "204": "No content"}[status]}
        if schema:
            success["content"] = {"application/json": {"schema": schema, "example": example}}
        else:
            assert status == "204"
        tag = "Ingestion" if name == "reprocessVersion" else next(
            title for prefix, title in TAGS.items() if path.removeprefix("/api/v1/").startswith(prefix))
        op = {"operationId": name, "summary": summary, "description": description, "tags": [tag],
              "security": [{"Session": []}] + [{r.title(): []} for r in realms],
              "x-application": application, "x-permissions": perms, "parameters": params,
              "responses": {status: success, **errors}}
        if "requestBody" in raw:
            assert body is not None
            op["requestBody"] = raw["requestBody"]
            op["requestBody"]["content"]["application/json"]["example"] = body
        elif body is not None:
            assert name == "uploadContent"
            op["requestBody"] = {"required": True, "content": {"application/octet-stream": {
                "schema": {**S, "format": "binary", "description": "Raw file bytes, up to 8 MiB. The example uses UTF-8."},
                "example": body}}}
        assert method.lower() not in paths.setdefault(path, {})
        paths[path][method.lower()] = op
    collect(paths, components["schemas"])
    collect(components["responses"], components["schemas"])
    return {"openapi": "3.1.0", "info": {"title": "AxiosAI application interfaces", "version": "v1",
            "description": "Selected desktop console operations for existing user sessions. Examples are synthetic. No public API keys or sandbox."},
            "servers": [{"url": "/", "description": "Configured console origin"}],
            "tags": [{"name": t} for t in dict.fromkeys(TAGS.values())], "paths": paths, "components": components}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    options = parser.parse_args()
    data = build()
    rendered = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    if options.check:
        if OUTPUT.read_text(encoding="utf8") != rendered:
            sys.exit("API contracts changed. Review and regenerate openapi.json.")
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(rendered, encoding="utf8", newline="\n")
    print(len(operations), "application operations,", len(data["components"]["schemas"]), "schemas")
