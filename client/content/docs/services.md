# Service directory

The local supervisor starts a gateway and several private Python applications. The active code path depends on the matched gateway route. A running service does not establish that the console uses it.

## Workspace runtime

- [Gateway](/docs/gateway) owns admission, identity, workspace routes and forwarding. [Search](/docs/retrieval), chat, operations, connectors, issues and notifications run inside this process.
- [Knowledge worker](/docs/ingestion) runs separately for indexing and purge work. Optional [email delivery](/docs/notifications) runs in its own loop inside the worker.
- [Assistant](/docs/generation) handles hosted generation. [Reasoning](/docs/reasoning) evaluates explicitly supplied evidence. [Knowledge](/docs/knowledge) serves graph queries and can run a projection thread.
- [Forms](/docs/forms) accepts website inquiries in the separately launched auth application.

## Optional processes

The [MCP server](/docs/mcp) translates tool requests, the [metadata adapter](/docs/metadata) queries OpenMetadata, and the [Voice API and agent](/docs/speech) handle different speech paths. They require independent configuration. PostgreSQL, Redis, Neo4j and the private object backend are [infrastructure](/docs/storage).

## Separate implementations

The local launcher also starts standalone [ingestion](/docs/legacy-ingestion), [retrieval](/docs/legacy-retrieval), [maintenance](/docs/legacy-maintenance) and [compliance](/docs/legacy-compliance) implementations. Keep their data and tests separate from the scoped console. The historical WebSocket notification app is outside the default runtime.
