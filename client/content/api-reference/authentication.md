# Authentication and scope

Each HTTP operation runs as a signed-in desktop user. A workspace selector chooses among existing memberships. It cannot grant access.

## User sessions

Send `X-Axios-Realm` with the matching `organizational` or `evaluation` sign-in. Data intelligence requires the organizational realm. The console sends the browser-managed session cookie with credentials enabled. In deployed environments the realm cookies are `__Host-axios_session_organizational` and `__Host-axios_session_evaluation`. Development uses the same names without the prefix. A shared session cookie can also be accepted.

Cookie-authenticated writes require an allowed browser `Origin`. The browser supplies that header. The gateway enforces origin and desktop access policies. Use the supported desktop console and keep its device checks enabled.

The alternative HTTP credential is `Authorization: Bearer $AXIOS_SESSION` with an existing WorkOS user session for that realm. The gateway gives the Authorization header precedence over cookies. Never paste a session, join token, or MCP grant into this site. [MCP grants](/api-reference/mcp) work only on the separate MCP transport.

## Select a workspace

1. `X-Workspace-Selection` holds a **tenant UUID**, despite its name. Without it, the gateway selects the first available membership by tenant ID.
2. `X-Axios-Workspace` holds a **workspace UUID** within that tenant. Otherwise selection follows workspace creation time, then ID.
3. The gateway checks the operation's realm, application entitlement and permission. The handler and data layer check object access within that scope. A document ID from another workspace cannot expand your view.

For reproducible development requests, set both selectors explicitly. A malformed UUID can cause 400. A denied membership or application can cause 403. A resource outside your view can appear as 404.

## Access changes

Check [errors](/api-reference/errors) before retrying. A signed-in user can lose permission between requests. Retrieval and citation reads recheck source visibility. A metadata answer also depends on the user's connected catalog account.
