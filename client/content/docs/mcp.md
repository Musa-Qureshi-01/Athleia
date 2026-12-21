# MCP server

The Model Context Protocol (MCP) server exposes selected read tools to an external client. Tool discovery and execution both return to the gateway for authorization.

## Issue a grant

Open **Integrations → MCP access** in an organization workspace. Inspect the input schema, select up to four tools, then choose **Create temporary access token**. Copy the token into the client's private bearer-token setting. It expires at session expiry or after 30 minutes, whichever comes first.

Available tools can include `search`, `documents`, `knowledge_graph`, `assets`, `metadata_search`, `metadata_lineage` and `metadata_quality`. The visible set depends on current permissions, application access and the grant.

## Run the local companion

From the repository root on Windows with uv installed, use an isolated environment for the MCP dependency set.

```powershell
uv venv tmp/task10/mcp-venv
uv pip install --python tmp/task10/mcp-venv/Scripts/python.exe -r services/mcp-service/requirements.txt
tmp/task10/mcp-venv/Scripts/python.exe -m uvicorn app.main:app --app-dir services/mcp-service --host 127.0.0.1 --port 8011
```

Point a Streamable HTTP client at `http://127.0.0.1:8011/mcp`. List tools, then try `documents` if granted. Compare results with the same user's library. Use **Revoke token** when finished.

## Trace a call

```flow
The companion owns MCP transport. The gateway resolves the session, grant and source permissions for each operation.
client|MCP client|Bearer grant
Streamable HTTP · list or call
service|MCP companion|Protocol validation
HTTP POST · dispatch
module|Gateway|Verify grant and scope
Python · invoke allowed operation
module|Tool adapter|Scoped read result
```

Set `AXIOS_MCP_API_GATEWAY` for a different gateway origin. Configure allowed hosts and origins for a managed deployment. This server does not support arbitrary server registration or stdio. Use [workflows](/docs/workflows) for approval-gated writes.
