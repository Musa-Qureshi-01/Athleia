# Security assessment and release blockers

The high and critical severity gate remains enforced. The CI workflow now discovers and replays the newest SQL migration and adds the Data Intelligence adapter to image verification. CI was edited locally. Its hosted run remains pending.

| Blocker | Required evidence |
| --- | --- |
| Blocking package advisories | Rebuild and scan approved digests with fixes or separately authorized time-limited exceptions. The current release has no new exception. |
| Authenticated capacity | Meet zero drops, unexpected failure and endpoint budgets for the normal and optional-service configurations. Stage long-duration provider capacity independently. |
| Live identity and integrations | Complete real WorkOS account journeys, GitHub and Drive OAuth consent and source permission revocation, approved SMTP send and delivery retry. |
| Managed infrastructure | Verify Supabase staging privileges and TLS, Redis/Neo4j and storage recovery, failover, backup retention, alerts and rollback. Do not inject outages into production to substitute for staging. |
| Production AI and media | Verify staging inference credentials, manually grade a broader contested corpus, substantiate account-level TTS commercial rights, and verify production media connectivity. |
| Browser accessibility | Review automated findings with keyboard and assistive-technology testing. Automated scans do not establish conformance. |

The production decision retains the [Task 13 managed release gates](../task13/verification.md) and the [Task 13A.1 image findings](../task13a1/verification.md).

| Image or dependency | Critical | High | High or critical with listed fix |
| --- | ---: | ---: | ---: |
| Gateway | 0 | 53 | 0 |
| Console | 0 | 2 | 0 |
| Voice | 0 | 22 | 0 |
| Data Intelligence adapter | 0 | 53 | 0 |
| OpenMetadata server | 0 | 6 | 6 |
| OpenMetadata ingestion | 20 | 591 | 171 |
| Elasticsearch | 8 | 182 | 189 |
| PostgreSQL / pgvector | 4 | 132 | 33 |
| Redis | 0 | 3 | 3 |
| Neo4j | 2 | 129 | 1 |
| LiveKit | 0 | 15 | 15 |
| ClickHouse fixture | 0 | 12 | 12 |

Trivy reported counts by image match, so a single advisory can occur in multiple packages or nested archives. Gateway and the metadata adapter share Debian util-linux findings. Console findings concern OpenSSL. The optional metadata ingestion image adds kernel headers, libxml2, aiohttp and Jackson findings. Elasticsearch also has Jackson and Netty findings. Managed replacement components require separate evidence. A listed fix must be verified in a compatible image before the corresponding gate closes.

The defensive API pass exercised fixture B2B/B2C authorization, cross-tenant resource isolation, entitlement and token revocation, upload admission and MCP grant/approval boundaries. The test results document exercised controls. They do not constitute a complete API penetration test. WorkOS metadata discovery is live, while hosted sign-in, GitHub and Drive consent, SMTP, managed privilege/failover and commercial voice-rights evidence remain open. Before staging, rotate any database or provider secret previously shared in chat. This run did not rotate external credentials or change managed infrastructure.

## Source and MCP dependency scan

The broad working-tree scan exceeded its time budget. The bounded repeat scanned 772 versioned or nonignored source and configuration text files and recognized seven dependency manifests. It reported zero secret matches in that snapshot. Ignored runtime environment files and Git history were outside its scope. The initial source scan found four high and four medium advisories against the standalone MCP SDK pin. Axios uses stateless Streamable HTTP and forwards grant checks to its API gateway on each request. Inspection found no SDK OAuth client or deprecated WebSocket transport wired into that service. The package advisories still warranted an upgrade. [Upstream MCP security advisories](https://github.com/modelcontextprotocol/python-sdk/security/advisories)

The patched 1.30.0 pin cleared all eight source-scan matches. A local synthetic ASGI test confirmed initialization, discovery and an authorized tool call, denied an ungranted tool, and returned 401 for a missing bearer and 403 for a rejected grant. Tool data came from a mocked Axios gateway, and no external execution was involved. The release workflow now adds a separate MCP dependency audit. The scan is bounded to recognized dependencies and matching rules. The remaining container gate is still red.
