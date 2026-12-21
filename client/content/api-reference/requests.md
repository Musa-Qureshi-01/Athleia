# Requests and responses

All HTTP paths here use the gateway’s `/api/v1` prefix. The version identifies the routing namespace. There is no published compatibility window or deprecation schedule for these application operations.

## Bodies and identifiers

Send `application/json` when a JSON body is shown. Leave the body empty for operations without one. [Upload content](/api-reference/upload-content) takes raw file bytes. A successful 204 has no body. Other examples show the actual envelope for each operation, including arrays and the `data` wrapper on [search](/api-reference/search-documents).

Use canonical hyphenated UUIDs in path segments. An invalid route can return 404 before body validation runs. Preserve the documented field casing. Timestamps use date-time strings unless the field specifies a numeric source value. A nullable field accepts `null`. An optional field may be absent.

## Pagination

[List documents](/api-reference/list-documents) defaults to 100 rows and accepts 1–200. For the next page, set `before` to the last ID returned. Continue with the same collection and workspace. The comparison is exclusive, in descending UUID order.

Other lists have their own bounds. Conversation history returns the most recent 100 messages in chronological order. Search `top_k` caps the passage window. Search does not return a continuation cursor.

## Duplicate admission

[Search documents](/api-reference/search-documents), [Send a message](/api-reference/send-message) and [Ask about metadata](/api-reference/ask-catalog) require a fresh UUID in `Idempotency-Key`. The example UUID is a placeholder. Generate a new one for each intended operation.

The gateway reserves the request before handler validation, with workspace, path and body fingerprint. Duplicate admission can return 409 without replaying the original response. After a timeout, inspect the conversation or resource before submitting another request. [Upload reservations](/api-reference/reserve-upload) use a separate `request_key` in JSON.

## Running examples

Examples use a POSIX shell, Python's standard library or Node.js with fetch and top-level await. They assume the environment described in [Make a first request](/api-reference#make-a-first-request). Choose a trusted development origin and synthetic data. Review the effects of writes before running copied commands. The editor checks parameter formats and JSON syntax only. The service validates field values and permissions.
