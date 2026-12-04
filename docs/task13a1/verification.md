# Security and release verification

**Public release remains NO-GO.** The local peak comparison is scoped to seeded data, real local authentication controls and a deterministic inference fixture. It does not validate managed TLS, external provider capacity, live production credentials, data replication, restore, or traffic failover. The [Task 13 gate register](../task13/verification.md) remains in force.

The short local peak and five-minute mixed workload cleared the fixture gates. The workload measured Voice readiness and the graph dependency failure path. Live voice provider capacity, mixed live graph capacity and sustained 40 RPS remain open. The original Task 13A 15-minute, 30-minute and two-hour runs also remain release gates. A larger account pool is needed before those tests so account and tenant quotas retain production semantics.

The fresh Trivy scan and CycloneDX SBOM completed for the standard Gateway verification image. It had **53 high, zero critical, and zero high findings with a fixed version** in the scanner database updated December 3, 2026. No advisory was filtered and no exception was added. The release gate still fails. The previous hardened Gateway and Voice scans recorded 22 highs each and Console recorded two. Those separately built images were not rescanned in this task. [Current Gateway findings](evidence/gateway-image-findings.json) · [Prior images and SBOMs](../task13a/security.md)

Debian currently marks the two Trixie OpenSSL QUIC advisories as vulnerable with deferred fixes. The Expat package tracker also lists unfixed issues in Trixie. A supported alternative base must pass a fresh full scan and native/runtime compatibility review. [OpenSSL advisory 107494](https://security-tracker.debian.org/tracker/CVE-2026-107494) · [OpenSSL advisory 124709](https://security-tracker.debian.org/tracker/CVE-2026-124709) · [Debian Expat tracker](https://security-tracker.debian.org/tracker/source-package/expat)

The Debian tracker lists Bookworm's OpenSSL as unaffected by those two QUIC advisories. The Task 12 Bookworm-family scan reported a critical `zlib1g` finding, and the Task 13A compatibility checks found ABI or wheel constraints on the alternative Distroless and Alpine images. This task did not change the runtime base. [Task 12 security audit](../task12/security.md) · [Task 13A image and native-library comparison](../task13a/security.md)

## Regression tests

The foundation, gateway, WorkOS, ingestion and retrieval run finished with **63 passed, 5 skipped, zero failures** in 97.55 seconds. Passing checks included signed realm boundaries, RLS, tenant ownership, quota concurrency and recovery, authorized graph projection and review, the Neo4j unique-index plan, and connector permission enforcement. The skipped tests require an opted-in database workload, pinned local MiniLM files, the local Docker parser image, browser capture or the extended knowledge workload. Task 13A recorded separate passes for those opt-ins. This run did not re-execute them. [Prior opt-in results](../task13a/verification.md)

The independent domain regressions passed **27 tests** across Maintenance (6), Compliance (7) and Reasoning (14). Each ran in its own process with service-local imports and disposable database settings.

All benchmark and test containers used the `axios` Compose project. The verification-only containers were removed after the final peak. Docker confirmed that the five development services remained running under `axios`, with PostgreSQL, Redis and Neo4j healthy.
