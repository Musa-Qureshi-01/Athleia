# Errors and limits

Inspect the HTTP status first. The application usually returns a JSON object with a `detail` string. Framework validation can return a list instead.

## Read an error

An illustrative denial looks like this.

```json
{"detail":"Operation denied"}
```

For a malformed search request, inspect the location in each validation item. The following example omits the required query.

```json
{"detail":[{"type":"missing","loc":["body","query"],"msg":"Field required","input":{}}]}
```

- **400 or 422** — check selectors, the admission key, body shape and field constraints. Correct the input first.
- **401** — renew the user session. **403** — check origin, device, realm, permissions and application access. Check the connected identity for catalog calls.
- **404** — verify the path and resource visibility in the selected workspace.
- **409** — inspect the current state. A duplicate AI request, invalid job transition or missing catalog connection can require different action.
- **413 or 415** — reduce the payload or correct the file type and encoding.
- **429** — check rate or query allowance. **503 or 504** — a dependency may be offline, busy or past its deadline.

When present, include `X-Request-ID` in a support report. Early gateway failures can lack that header. Omit session values, file contents and personal data.

## Limits and retry guidance

Limits can apply by address, user, account, organization and operation class. No fixed public quota is advertised. The gateway normally bounds bodies at 1 MiB and ingestion writes at 51 MiB. A single reserved file has a separate 8 MiB ceiling that can be lower by deployment.

Use `Retry-After` seconds when present. For transient failures on reads, use bounded backoff with jitter. A depleted query allowance may require account action. Avoid automatically replaying writes or generating a new [admission key](/api-reference/requests#duplicate-admission) after an ambiguous failure.

## Timeouts

The console normally stops waiting after 12 seconds and allows 50 seconds for chat and selected longer operations. Search enforces its own time budget. Catalog access can report 504. A client timeout does not establish whether the server committed a change. Poll [job status](/api-reference/get-job) after an interrupted upload if you have a job ID.
