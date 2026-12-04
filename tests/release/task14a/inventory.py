"""Static release inventory. Runtime reachability is verified separately."""

import ast
import json
from pathlib import Path


def scan_routes(path):
    tree = ast.parse(path.read_text(encoding="utf-8-sig"))
    for decl in ast.walk(tree):
        if not isinstance(decl, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        for decorator in decl.decorator_list:
            if not isinstance(decorator, ast.Call) or not isinstance(decorator.func, ast.Attribute):
                continue
            method = decorator.func.attr
            if method not in ("get", "post", "put", "patch", "delete", "head", "options", "websocket", "api_route"):
                continue
            if not decorator.args or not isinstance(decorator.args[0], ast.Constant) or not isinstance(decorator.args[0].value, str):
                continue
            yield {"method": method.upper(), "route_literal": decorator.args[0].value,
                   "path": path.as_posix(), "handler": decl.name, "line": decl.lineno}


def collect():
    routes = []
    paths = ("gateway/app", "shared", "services")
    workers = []
    for root in map(Path, paths):
        for path in sorted(root.rglob("*.py")):
            if any(part.startswith(".") or part in ("__pycache__", "venv", "node_modules", "tests") for part in path.parts):
                continue
            routes.extend(scan_routes(path))
            if any(term in path.stem for term in ("worker", "supervisor", "scheduler", "delivery")):
                workers.append(path.as_posix())
    pages = [str(p.parent.relative_to("client/app").as_posix()) for p in sorted(Path("client/app").rglob("page.tsx"))]
    dirs = {}
    for path in sorted(Path("services").iterdir()):
        if path.is_dir():
            dirs[path.name] = {"application_entry": (path / "app/main.py").exists(),
                               "has_python_source": any(path.rglob("*.py"))}
    return {
        "source_routes": routes,
        "frontend_pages": pages,
        "service_directories": dirs,
        "worker_paths": workers,
        "migrations": [p.name for p in sorted(Path("database/migrations").glob("*.sql"))],
        "compose": [p.as_posix() for p in sorted(Path("infra").glob("compose*.yml"))],
    }


if __name__ == "__main__":
    out = collect()
    Path("tmp/task14a/inventory.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    print({key: len(value) for key, value in out.items()})
