# Authentication

AxiosAI separates organizational and evaluation accounts into WorkOS realms. A realm identifies the sign-in application whose session the gateway must verify.

## Follow a browser sign-in

```flow
Hosted sign-in uses a browser redirect and proof key for code exchange (PKCE). The selected workspace is evaluated after identity verification.
client|Desktop browser|Choose account realm
HTTP · request authorization
module|Gateway|Realm-specific configuration
Browser redirect · state and PKCE challenge
external|WorkOS|Authenticate user
Browser redirect · authorization code
client|Console callback|Verify state
HTTP · send code and verifier
module|Gateway|Exchange and verify session
SQL · resolve membership
store|PostgreSQL|Workspace context and permissions
```

The gateway checks token trust against the selected application and sets a realm-specific HttpOnly cookie for the browser flow. Protected requests check the session and active membership. Sign in again when a session expires. The [evaluation form](/docs/quickstart) opens a separate local preview.

## Configure identity

Register distinct WorkOS applications and the console callback in both. Set `WORKOS_ORGANIZATIONAL_CLIENT_ID` and `WORKOS_ORGANIZATIONAL_API_KEY` for organizations. The evaluation configuration uses the historical names `WORKOS_EVOLUTION_CLIENT_ID` and `WORKOS_EVOLUTION_API_KEY`. Set `WORKOS_REDIRECT_URI` to the registered callback and configure allowed console origins.

Use a desktop browser. Both the client and gateway enforce the device policy. An authenticated user still needs [authorization](/docs/access) for each application and operation.
