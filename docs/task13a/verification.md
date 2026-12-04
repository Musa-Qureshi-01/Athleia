# Verification and release decision

**NO-GO for public deployment.** The performance fixture does not certify 10,000 registered users, managed capacity or live-provider behavior. The release remains subject to all security and managed dependency gates.

The original and optimized hosts ran the local Task 13 topology using synthetic documents and JWTs and the same model fixture. The hosted database, production DNS, WorkOS tenants, external connector state, and normal Axios development data were outside the experiment. The managed gates stay open for TLS and DNS, production migration and privileges, replication and restore, WorkOS browser flows, GitHub and Drive OAuth, SMTP, production voice rights, multi-host rollback and actual paging. [Task 13 verification](../task13/verification.md)

| Check | Actual result |
| --- | --- |
| Authenticated peak and short soak | Peak missed throughput, admission and endpoint budgets. The same-topology short soak had zero drops after remediation. A private-network repeat still missed peak. Longer soaks are gated by a passing peak. |
| Foundation and gateway suite | **61 passed, 1 failed, 5 opt-in skips** on the full run and repeat. The real Neo4j projection/review test also failed in an isolated rerun with `503 Knowledge graph unavailable`. The other two graph tests passed. The suite still exercised signed realm checks, revocation, CSRF, RLS, tenant isolation and scope enforcement. |
| Admission regression | The dedicated Redis regression verified nonincrement of later scopes after a rejection, existing key TTLs and signed B2B/B2C admission on a shared IP. |
| Domain services | **27 passed** across Maintenance, Compliance and Reasoning. |
| Investigated opt-ins | Both database workloads passed. Retrieval, the parser/OCR corpus, and the browser flow each passed in isolated reruns. Running all optional workloads together reused a session-scoped database and produced pending jobs referencing an earlier temporary storage root. The initial local browser build was incomplete and its test expected a retired Google Workspace reference locator. The browser now verifies the managed integration view with the current standalone Console and integration schema. |
| Supply chain | The hardened Gateway and Voice images each retained 22 high findings and the Console retained two. Full findings and SBOMs were generated without exception filters. |
| Native Voice transport | Ten concurrent isolated LiveKit rooms each received a synthetic audio frame using the hardened Voice image. Median paired join was 1,566 ms and median first remote frame after paired join was 3,106 ms. No external STT or TTS calls were made. |
| Local Docker cleanup | Disposable Task 13A containers and the temporary release stack were removed after verification. The normal PostgreSQL, Redis, Neo4j, LiveKit and Voice agent remain grouped under `axios`. The validated `verify` Compose profile groups future optional fixtures there using isolated data services and ports. |
