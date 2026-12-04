# Ownership and request flow

OpenMetadata 2.0.10 was selected from the 2.0 maintenance line. The local Compose profile pins the server, search and CLI images by digest. The upstream OpenMetadata repository is licensed under Apache 2.0. [Pinned OpenMetadata release](https://github.com/open-metadata/OpenMetadata/releases/tag/2.0.10-release) · [OpenMetadata license](https://github.com/open-metadata/OpenMetadata/blob/2.0.10-release/LICENSE)

The API Gateway authenticates the Axios session and enforces realm, tenant, workspace, RBAC and the explicit application entitlement. Integration Service registers the connection and encrypts each user's credential with the existing integration vault format. Encryption binds the ciphertext to the tenant, workspace and Axios principal. The private adapter receives a server-authenticated request and selects the OpenMetadata origin from an operator-owned tenant-to-origin map. The API accepts no user-provided origin or arbitrary upstream path. Production origins require HTTPS. The local profile alone permits its fixed Compose hostname over HTTP.

Each organization gets an independent OpenMetadata deployment. OpenMetadata authenticates the individual user token, resolves the same email as the Axios work account and re-evaluates that user's native policies on every metadata read. Admin and bot tokens are excluded from the Axios read path. Browsing candidate results, following lineage and reading quality all call upstream APIs with that credential. Search matches and lineage nodes are independently resolved by ID before returning data. Edges leading through inaccessible assets, remote sample values, raw SQL, connector credentials and arbitrary result payloads are omitted. Axios verifies the local entitlement and credential again before returning asynchronous dependency results, including MCP tool responses.

Source administrators must configure OpenMetadata RBAC and propagate classifications/access policies there. This release does not infer source SQL grants or mirror row-level warehouse policy. It exposes metadata only. Configured upstream destinations should be restricted at the deployment network boundary.

The adapter bounds concurrent requests and remote calls, response bytes, result counts and lineage depth. A short per-instance circuit breaker handles repeated dependency failures. Connection pools are reused. Metadata content and permission decisions are not cached across requests, so a source policy change is not masked by cached results. OpenMetadata manages its own search index, native ingestion checkpoints, and quality schedules.

OpenMetadata owns structured source inventories and graphs. Graphify and Neo4j still own document-derived knowledge. PostgreSQL stores a scoped link from an OpenMetadata table UUID to an existing canonical asset UUID. A readable link still requires both OpenMetadata access and the existing Axios evidence-backed asset permission. No OpenMetadata graph is copied to Neo4j.

## API

Public paths below are prefixed with `/api/v1/data-intelligence`. Responses are private and subject to normal gateway authority.

| Method and path | Contract |
| --- | --- |
| GET `/connection` | Registration, saved credential and runtime configuration state. A saved credential may have expired upstream. |
| POST, DELETE `/connection` | Register or remove the operator-assigned instance for the workspace. Requires organization management. Removing the connection cascades to Axios credentials and canonical asset links. |
| PUT, DELETE `/credential` | Associate a non-admin OpenMetadata user token with the requesting principal, or remove it from Axios. The upstream token can be revoked in OpenMetadata. |
| POST `/read` | Search, entity inspection, lineage or table quality. Accepts typed kind/UUID, capped query, offset and traversal depth. Returns bounded records with Axios source links. |
| POST `/ask` | Explicit metadata question, optionally anchored to a table UUID. Returns a deterministic answer with source links. |
| PUT `/asset-link` | Associate an authorized table UUID with a readable canonical asset UUID. Requires organization management. |
| DELETE `/asset-link/{metadata_id}/{asset_id}` | Remove a scoped link. Requires organization management. |

MCP adds `metadata_search`, `metadata_lineage` and `metadata_quality` to the existing grant flow. It translates to the same read calls. The upstream OpenMetadata MCP endpoint stays separate and server-side. Tools for remote writes, SQL, policy editing and connector credential changes are outside Axios's MCP catalog. [Official REST API](https://docs.open-metadata.org/v2.0.x/main-concepts/metadata-standard/apis) · [OpenMetadata MCP](https://docs.open-metadata.org/v2.0.x/how-to-guides/mcp/connect)
