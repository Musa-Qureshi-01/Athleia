"""Run with the optional OpenAPI validation dependencies installed."""
import json
import re

from jsonschema import Draft202012Validator, FormatChecker
from openapi_spec_validator import validate

from generate import OUTPUT, SOURCE, build

spec = json.loads(OUTPUT.read_text(encoding="utf8"))
assert spec == build(), "Regenerate the application specification"
assert SOURCE["openapi"] == spec["openapi"]
validate(spec)
validator = Draft202012Validator(spec, format_checker=FormatChecker())
ids = set()
count = 0


def check_refs(node):
    if isinstance(node, list):
        for item in node:
            check_refs(item)
    elif isinstance(node, dict):
        if "$ref" in node:
            assert node["$ref"].startswith("#/components/")
            value = spec
            for part in node["$ref"][2:].split("/"):
                value = value[part]
        for item in node.values():
            check_refs(item)


check_refs(spec)
assert not re.search(r'localhost|127\.0\.0\.1|__gateway|/internal/|/admin/|axm_|X-Axios-Service|PRIVATE KEY', json.dumps(spec))
for path, methods in spec["paths"].items():
    assert path.startswith("/api/v1/")
    for method, op in methods.items():
        assert op["operationId"] not in ids
        ids.add(op["operationId"])
        assert {"Session": []} in op["security"]
        assert all(len(item) == 1 for item in op["security"])
        assert op["x-permissions"]
        for param in op["parameters"]:
            if "example" in param:
                validator.evolve(schema=param["schema"]).validate(param["example"])
            else:
                assert not param["required"]
        for part in [op.get("requestBody", {}), *op["responses"].values()]:
            if "$ref" in part:
                part = spec["components"]["responses"][part["$ref"].split("/")[-1]]
            for media in part.get("content", {}).values():
                validator.evolve(schema=media["schema"]).validate(media["example"])
                count += 1
print(f"Validated OpenAPI {spec['openapi']}, {len(ids)} operations, {count} body examples including shared errors")
