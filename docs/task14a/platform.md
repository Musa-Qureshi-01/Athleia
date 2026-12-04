# Platform verification and feature availability

The audit reviewed the master ERD, database ownership and migration history, release Compose files, gateway positive route inventory, current Console tree, and Tasks 03–14 reports. The static inventory recorded 212 decorated route literals, 59 Next.js pages, 11 service folders, 23 SQL migrations and 10 Compose files. A route literal can belong to a legacy process or be mounted under a prefix. The counts describe source coverage and do not imply public reachability.

| Surface | Release availability | Evidence and remaining work |
| --- | --- | --- |
| WorkOS organizational and personal | Staging candidate | Both configured discovery endpoints returned 200 with HTTPS signing-key URLs. Signed fixture sessions exercised realms, permissions and workspace selection. Hosted invitation, consent, secure-cookie and revocation journeys still require real staging accounts. |
| Console, website and evaluation | Staging candidate | Production Console image built. Evaluation remains a browser-only preview. Live provider and optional pages keep explicit availability states. |
| Document ingestion and versioning | Staging candidate | Parser/OCR corpus, retries, private source access, derivatives and version transitions exercised on local fixtures. Managed object recovery and real throughput remain open. |
| Enterprise Search | Staging candidate | PostgreSQL hybrid retrieval and offline MiniLM ranking rerun. Revocation, account isolation and degraded retrieval were covered in regression. |
| Assistant and grounded reasoning | Limited fixture verification | Conversation, evidence lineage, cross-tenant access and deterministic no-evidence abstention exercised. Live-provider results and AI quality limits are separate. |
| Graphify and Neo4j | Staging candidate | Actual local Bolt projection, authorized traversal, review and bounded-index tests passed in the final suite. Managed graph restore and mixed peak live graph load remain open. |
| Maintenance and Compliance | Advisory, limited release | Independent service tests and scoped API flows covered canonical assets, readings, assessment/review, and evidence permissions. No certification, operational control or field-validated RUL is claimed. |
| Issues and Notifications | In-app staging candidate | Persistent ticket, assignment, source ACL, lifecycle and notification queue tests ran. No configured staging SMTP delivery or connected-channel verification. |
| Voice | Local integration candidate | Ten concurrent isolated rooms transported synthetic samples. Direct Deepgram and ElevenLabs probes used synthetic speech. Physical microphone and production-provider concurrency were not rerun. Commercial rights remain unverified. |
| MCP and connector workflows | Limited staging | Grant checks, deny paths, stateless transport and approval bindings have fixture coverage. GitHub and Drive OAuth need live staging consent and synchronized-source revocation checks. |
| Data Intelligence | Optional staging candidate | Native OpenMetadata with isolated PostgreSQL and ClickHouse, catalog and scoped metadata reads. The quality workflow now supports a protected source credential map. Organization entitlement remains off by default. |
| Investigations, reference integrations, broader legacy tools | Preview or unavailable | The Console registry marks investigations as preview and some integrations as references. Empty issue scaffold and older standalone notification code do not provide the active functionality. The legacy Groq adapter contains a mock response, while the scoped generation route checks for a configured credential. |
| Workspace administration, quotas and account settings | Staging candidate | Fixture workspace selection, readiness, permission boundaries and quota outcomes were verified. Managed administrator onboarding and configured identity-provider flows remain pending. |
| Telemetry and Asset Intelligence | Advisory, limited release | Local canonical asset and telemetry ingestion flows were exercised. No production sensor integration or independently validated live model was used. |
| Browser evaluation, navigation, favorites and recents | Preview or staging | Primary workspace routes were loaded at both viewport widths. Evaluation keeps demo state local, and authorization remains fixture-based in this browser run. |
| Managed production infrastructure | Blocked | Supabase privilege/failover and staged object restoration need an approved managed environment. Public deployment was not performed. |

The default regression suite completed with **67 passed and six explicit opt-in skips**. The four database, knowledge, parser and retrieval opt-ins were rerun in separate processes. Retrieval required the existing ONNX-enabled test environment. Independent Maintenance, Compliance and Reasoning suites added **27 passing tests**. The initial platform run had an intermittent Operations 503. The full rerun passed, so it remains a regression signal with no confirmed root cause. The sixth opt-in is the live reasoning probe reported separately.

[Master architecture](../arch-and-design-sepcs.md) · [Master ERD](../database/master-erd.md) · [Service ownership](../task11b/README.md)

The responsive browser run completed 57 records at desktop and mobile widths, with zero horizontal overflow. Automated accessibility checks reported one serious color-contrast finding on each of the six Data Intelligence pages. Public marketing pages, unseeded dynamic routes and manual assistive-technology journeys are outside these browser results.

The native OpenMetadata 2.0.10 quality CLI completed against the disposable PostgreSQL fixture in 8.04 seconds with zero logged errors and three processed records. Its source account had SELECT on the fixture table and no INSERT access. The protected workflow places credentials in the official YAML runner's service connection map. OpenMetadata API masking remains enabled. [OpenMetadata external quality workflow](https://docs.open-metadata.org/v2.0.x/connectors/database/postgres/yaml#data-quality)

In the isolated LiveKit fixture, ten concurrent rooms carried synthetic audio. Measured median/max paired join time was 1,894.3/1,950.5 ms and first frame was 1,403.9/1,788.6 ms. The configured Flash v2.5 voice generated 50,617 bytes and returned first audio in 581.2 ms. The Nova-3 probe transcribed the resulting synthetic clip in 1,641.1 ms. The provider subscription endpoint returned HTTP 401. These are separate live provider and real local transport checks. A single physical microphone-to-grounded-audio journey and commercial rights remain unverified.


The ingestion corpus indexed all 12 files and found all 48 expected field checks. Task 14 supplied the previously verified native PostgreSQL and ClickHouse catalog entries, fixture view lineage, glossary, source-token revocation and adapter outage/recovery. Task 14A independently reran native PostgreSQL quality and the Console authorization journeys. [Task 14 evidence](../task14/verification.md)


Separate repository-level regression runs added **39 passing Gateway tests**. Legacy standalone suites returned **19 passed and 17 failed**. Some assertions expect unauthenticated requests to succeed against services that now enforce internal access. The rest include outdated health response shapes, legacy classifier behavior and an empty standalone retrieval result. Current foundation regression passed independently. No standalone guard was weakened to satisfy an old test.

| Standalone suite | Passed | Failed |
| --- | ---: | ---: |
| Assistant | 1 | 3 |
| Ingestion | 5 | 7 |
| Knowledge | 6 | 2 |
| Retrieval | 7 | 3 |
| Notifications | 0 | 2 |
