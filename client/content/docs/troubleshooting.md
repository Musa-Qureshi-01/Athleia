# Common problems

Start with the first step that fails. Record the time, workspace, action, request ID and visible error without sharing credentials or document contents.

## The site builds but the console fails

Check the browser's gateway origin and the running process on that port. A public page can load with the backend stopped. Check [environment setup](/docs/configuration) and [readiness](/docs/observability). If the build fails while resolving a font, check outbound access from the build environment.

## Sign-in or a query is denied

Use a desktop, allow browser storage and confirm the correct account realm. For an expired session, sign in again. For an organization invitation, use the invited email. A forbidden action may require an entitlement, role or document grant. Check [organization access](/docs/access). When rate limited, respect the retry interval and check the query allowance.

## An upload never becomes searchable

Check file size, extension, signature and text encoding. For a pending job, verify the worker login and shared object location. For a parser failure, verify Docker and the [local image](/docs/running). For an embedding failure, compare the configured model revision with the installed revision. Correct the cause before retrying.

## Search works but chat fails

Confirm a current passage is visible. Try a new question with an exact identifier. If the response is unavailable, verify the [generation path](/docs/generation), model name and capacity. If a passage became inaccessible, recheck its version and sharing settings.

## An integration stops responding

For [file sync](/docs/connectors), check target access, size and consent. For [MCP](/docs/mcp), check grant expiry and the underlying sign-in session. For [Data Intelligence](/docs/openmetadata), verify registration and the member's token. For [Voice](/docs/voice-setup), test typed input, recorded transcription and a realtime session separately.

## A migration stops

Check the database target, applied migration prefix and current migration owner. Never edit applied SQL to clear a checksum mismatch. Review [migration recovery](/docs/database) before retrying.
