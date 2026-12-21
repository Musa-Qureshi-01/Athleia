# Gateway and requests

The gateway applies request policy before dispatch. It also hosts the routers for identity, documents, search, chat, operations, integrations, issues, notifications and voice control.

## Trace a live search

```flow
Enterprise Search follows an in-process route. A service name in a policy does not imply a network hop.
client|Console|Question and search mode
HTTP POST · session and workspace
service|Gateway middleware|Policy, limits and authorization
Python call · authorized request
module|Knowledge router|Search plan and ranking
SQL · live passages
store|PostgreSQL|Visible candidates
SQL result · authorized rows
module|Gateway response|Passages and context
HTTP · JSON response
client|Console|Source preview
```

Middleware supplies a request ID, limits body size and checks the route, origin and device policy. Protected operations resolve a session and check workspace permissions and application access. Redis supports request limits. AI requests also pass through allowance checks. See [Authentication](/docs/identity).

## Forward a request

The gateway mounts specific routers before its catch-all proxy. For an allowed proxy request such as a demo form, the router selects an available instance from the configured registry. The proxy forwards over HTTP with retry and circuit policies. An unavailable pool can fail the request before forwarding.

Embedded modules can also call private services directly. For example, [reasoning](/docs/reasoning) posts a checked evidence set to its own process. Inspect the matched handler before debugging a registry entry.

## Configure the gateway

Supply a restricted database login, Redis, approved console origins and the appropriate service keys. [Environment setup](/docs/configuration) covers the split. A running process may still fail [readiness](/docs/observability).
