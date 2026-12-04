# Task 10 · Enterprise integrations, MCP and workflows

## Design

The Integration Service is an embedded backend module in `shared/integrations/connectors.py`. It owns OAuth and synchronization independently of MCP discovery, tool grants and workflow execution. See the [service reconciliation](../task11b/README.md).

This implementation shares Axios's WorkOS boundary, scoped PostgreSQL connection pool, Redis admission limits, ingestion jobs and revalidated evidence. The Python SDK serves stateless MCP Streamable HTTP on a separate loopback port. It delegates tool discovery and invocation to the Axios authority. The companion receives no PostgreSQL, OAuth or object-store credentials.

- [IBM ContextForge](https://github.com/IBM/mcp-context-forge) is Apache-2.0. Its architecture includes Redis, Streamable HTTP, a registry, plugins and team-based authorization. Axios's workspace identity and document ACLs would need a verified mapping into that authorization model. This release uses the [official MIT-licensed SDK](https://github.com/modelcontextprotocol/python-sdk) pinned in the isolated MCP environment.
- [LangGraph](https://github.com/langchain-ai/langgraph) is MIT and supports persistent state and human interrupts. The implemented workflow is a bounded state machine over PostgreSQL checkpoints. It runs one explicitly selected action at a time and reuses domain tool adapters. It does not give a model control over tool sequencing. No extra checkpoint database is needed.
- The registry currently contains the Axios server and four typed read tools: active evidence search, document list, document-scoped Knowledge Explorer graph, and canonical asset list. Arbitrary server registration, outbound MCP federation, legacy SSE and stdio are outside this release.

## Local startup

Apply `011_01_integrations.sql` to local PostgreSQL, then reload the Axios gateway. Run the MCP companion on loopback. The root supervisor also starts it when `AXIOS_ENABLE_MCP=1` is set. Supply an isolated interpreter as `AXIOS_MCP_PYTHON` because the MCP package and the gateway use different locksets.

```powershell
uv venv tmp/task10/mcp-venv
uv pip install --python tmp/task10/mcp-venv/Scripts/python.exe -r services/mcp-service/requirements.txt
tmp/task10/mcp-venv/Scripts/python.exe -m uvicorn app.main:app --app-dir services/mcp-service --host 127.0.0.1 --port 8011
```

Use **Integrations → MCP access** to issue a short-lived credential for the selected tools. Configure a client for `http://127.0.0.1:8011/mcp` and add `Authorization: Bearer <token>`. This is operator-issued bearer access. The service does not provide dynamic registration or an OAuth authorization server for external MCP clients. Use HTTPS ingress, explicit host/origin allowlists and network policy for managed deployments.

### Provider configuration

Set the following secrets in the gateway process environment using the local supervisor's private root `.env` or the deployment secret store. Only the gateway receives them.

| Setting | Purpose |
| --- | --- |
| `AXIOS_CONNECT_ENCRYPTION_KEY` | Fernet key for PKCE verifier and provider tokens. Back up the key in the secret store. Replacing it without first re-encrypting the records requires reconnecting sources. |
| `AXIOS_CONNECT_GITHUB_CLIENT_ID`, `AXIOS_CONNECT_GITHUB_CLIENT_SECRET` | [GitHub App](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) with selected repository installations, Contents read access and expiring user access tokens. |
| `AXIOS_CONNECT_GOOGLE_CLIENT_ID`, `AXIOS_CONNECT_GOOGLE_CLIENT_SECRET` | Google OAuth web client and enabled Drive API. The Google app may require OAuth verification for the [Drive read-only scope](https://developers.google.com/workspace/drive/api/guides/api-specific-auth). |
| `AXIOS_CONNECT_REDIRECT_URI` | Register this exact callback with both providers. Local default is `http://localhost:3000/workspace/integrations/connect`. |

From **Source connections**, an organization administrator can authorize an exact GitHub file path (`owner/repo/path`) or exact Drive file ID. Sync supports selected files up to 1 MiB and exports Google Docs as text. GitHub checks the blob revision. Drive checks its provider version before and after download. Matching revisions return unchanged and renew verification. New revisions are registered under stable idempotency keys and use the existing private upload and document workers. There is no folder, organization-wide, background or webhook synchronization in this version.

## Security and lifecycle

- MCP grants store a SHA-256 fingerprint of a random bearer and bind its scopes to one WorkOS session, tenant, workspace and principal. Use requires current membership, a current underlying session, current entitlement, and current source ACLs. Individual grants can be revoked. Registry discovery returns only authorized tools. The MCP companion applies a 64 KiB request cap, eight concurrent dispatch slots, explicit host/origin protection and per-call timeouts.
- Provider OAuth uses PKCE, expiring one-time state, and the originating WorkOS session. Fernet ciphertext is bound to its flow ID or source ID. Provider requests use only fixed HTTPS origins and fixed methods. Redirects and provider download URLs are ignored. Credential refresh is bounded to one attempt per sync. Disconnect clears Axios credentials and asks the provider to revoke the token, reporting whether revocation was confirmed.
- Connector copies are owner-only. Every document access checks active connection state, unexpired credential and a successful source check in the past 15 minutes. A failed source verification or local disconnect hides the copy from document, retrieval and graph consumers. The check is a freshness lease. Provider ACL changes take effect on the next sync or expiry, whichever comes first. Cross-provider identity correlation and replication of shared provider ACLs are outside this release.
- User-defined workflow plans allow at most four steps. The authority revalidates tool access on each one. The run row and current step are locked during execution. Steps store receipts and advance transactionally. Retrying an already committed step returns its receipt without replay. Evidence is returned to the active caller and excluded from persisted receipts. A sync workflow step requires an administrator approval tied to its run, step and canonical argument digest. Approvals expire after ten minutes and are consumed transactionally. Cancellation is available between steps. The tool catalog provides no external mutating or safety-critical industrial actions. Tool output never expands the workflow or changes authorization.

## API

Normal management requests use the organization WorkOS session and workspace selector. The dispatch exchange accepts only a scoped MCP bearer token.

| Method | Path below `/api/v1/integrations` | Behavior |
| --- | --- | --- |
| GET | `/mcp` | Authorized catalog, local transport reachability and issued grants. |
| POST | `/mcp/grants` | Mint temporary access for a supplied tool subset. Token displayed once. |
| DELETE | `/mcp/grants/{id}` | Revoke caller-owned grant. |
| POST | `/mcp/dispatch` | List or call the token's own typed tools. |
| GET | `/connections` | Configured providers and caller-owned connections. |
| POST | `/oauth/start`, `/oauth/finish` | Start and complete the source-specific authorization. |
| POST | `/connections/{id}/sync` | Read provider revision and queue changed content. |
| DELETE | `/connections/{id}` | Disconnect and attempt provider revocation. |
| GET/POST | `/runs` | Inspect or create a bounded plan with a request UUID. |
| POST | `/runs/{id}/step` | Resume from a specific checkpoint. |
| POST | `/runs/{id}/approve`, `/runs/{id}/cancel` | Approve the exact pending step or cancel the run. |

## Measurement and rollout

The official client and server negotiated MCP protocol `2025-11-25` in a fixture transport run. All 30 allowed tool calls completed, with p50 7.00 ms and p95 8.60 ms. The fixture also exercised unauthorized tool names, request limits, revoked credentials and malicious-looking source text. These timings exclude PostgreSQL, live vendor APIs and public-network latency.

The final foundation, WorkOS, ingestion and retrieval run recorded **52 passed and 9 skipped**. The integration fixtures completed an authorized read plan and an approved sync plan, verified that an unchanged revision did not enqueue a duplicate, and confirmed that an upstream 403 hid the synchronized copy. The frontend production build passed. A mobile browser fixture exercised provider availability, temporary token issuance and workflow history. The local MCP health endpoint was reachable and the gateway denied unauthenticated tool dispatch.

No provider OAuth credentials were configured on this installation. Connector validation used controlled provider responses and a real disposable database. The workflow makes no LLM requests, so this experiment produced no model inference charges. Live synchronization reliability and LLM-enhanced workflow completion rates were not measured. Customer-supplied source permissions, endpoint ingress, credential rotation and vendor differences should be verified before rollout.
