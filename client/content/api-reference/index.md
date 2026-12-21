# API Reference

Explore the HTTP requests used by the AxiosAI desktop console, follow an indexing job, or connect a client to a local MCP companion.

> These application interfaces require an existing deployment and a signed-in user. AxiosAI currently offers no public developer API keys, official SDKs or hosted testing sandbox.

## Make a first request

Start with [List documents](/api-reference/list-documents). It reads the selected workspace without changing it. Your account needs the documents application and `workspace.read`. In a signed-in desktop console, inspect the request in your browser’s Network panel when you open Documents.

For authorized development, use the HTTPS origin that serves your gateway as `AXIOS_ORIGIN`, without a trailing slash. The console normally uses the same origin. Each path includes `/api/v1`. Set `AXIOS_SESSION` only in a trusted development environment that already supplies a WorkOS session. Leave browser cookies in the browser.

```bash
curl -sS "$AXIOS_ORIGIN/api/v1/ingest/documents?limit=1" \
  -H "Authorization: Bearer $AXIOS_SESSION" \
  -H "X-Axios-Realm: organizational"
```

A successful request returns HTTP 200 and a JSON array. An empty array means no visible documents matched. On 401 or 403, check [authentication and scope](/api-reference/authentication).

## Explore a workflow

- [Upload and index a file](/api-reference/indexing), then [search its passages](/api-reference/search-documents).
- [Send a message](/api-reference/send-message) and [read its citations](/api-reference/get-conversation).
- [Connect a voice room](/api-reference/voice) or [discover MCP tools](/api-reference/mcp).

## HTTP operations

The specification covers selected console operations. Use the language menu on each page to generate examples. Identifiers, contents, credentials and responses are illustrative. Editing an example sends no network request.
