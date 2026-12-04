# Container findings and release gates

The high and critical vulnerability gate remains blocking. [Package and advisory inventory](security-evidence.json) records image, package, installed version, advisory and the scanner's fixed version where one is published. Advisory counts are package matches. The same source-package advisory may be reported for multiple binaries or nested manifests.

Gateway and the metadata adapter carry repeated findings across the util-linux family (including libmount, libblkid, libuuid, login and mount), alongside OpenSSL, SQLite, ncurses, systemd, libacl and Perl findings. The four util-linux IDs flagged for the active trixie version remain open in the Debian tracker. The standard runtime uses non-root execution and installs build dependencies in a separate stage. Removing unused executable packages in a compatible minimal runtime reduces the package count but shared libraries can retain an advisory. [Debian util-linux tracker](https://security-tracker.debian.org/tracker/source-package/util-linux)

The Console's Debian 13 distroless image has CVE-2026-107494 and CVE-2026-124709 on libssl3t64 3.5.9-1~deb13u1. Axios's tested path terminates TLS at the reverse proxy and reaches the Console over HTTP. The two advisories are in OpenSSL's QUIC stack. The evaluation does not treat limited reachability as a passing scan. Debian lists the fixes as postponed for trixie. [Debian CVE-2026-107494](https://security-tracker.debian.org/tracker/CVE-2026-107494) · [Debian CVE-2026-124709](https://security-tracker.debian.org/tracker/CVE-2026-124709)

The pinned glibc hardened Python ABI candidate avoids carrying standard Debian utilities into the runtime, while still carrying affected OpenSSL, SQLite, expat, libuuid and terminal libraries. The earlier Alpine variant could not consume the pinned native LiveKit wheel, and the evaluated Debian 13 Python distroless base uses a different CPython ABI. This task retains the existing image policy and native dependency boundaries. OpenMetadata and its data services retain their own unremediated package sets, including Java archives, system libraries and Python dependencies. The exact artifact findings and versions are in the advisory inventory. [Task 13A native runtime comparison](../task13a/security.md)

The MCP SDK remains pinned to 1.30.0. This task does not broaden server transports, tool permissions or external write paths.

The regenerated CycloneDX archive contains 13 inventories: the 12 selected or supporting images and the alternate hardened Gateway. All 13 Trivy report commands completed with advisory suppression disabled. The scanner used the local release advisory database. Gateway and the metadata adapter each retain 53 high matches, the hardened Gateway and Voice each retain 22, and the Console retains two. The upstream OpenMetadata ingestion, Elasticsearch, PostgreSQL and Neo4j artifacts retain critical matches. These results block release. [CycloneDX inventories](sboms.zip) · [Package-level results](security-evidence.json)

## Upstream patch review

The Redis scan's three high matches map to one BusyBox advisory, CVE-2026-140044. Alpine publishes branch-specific fixed builds. The reviewed OpenMetadata server image and LiveKit also contain Alpine packages with fix versions listed. Upgrade the owning images and rescan their resolved digests so one library update does not obscure the other matches. [Alpine security tracker](https://security.alpinelinux.org/vuln/CVE-2026-140044)

The OpenMetadata ingestion image contains the critical Authlib CVE-2026-96760 match. The published follow-up includes 1.8.0 in the affected range and lists 1.9.0 as patched. Netty CVE-2026-75595 appears in both ingestion and Elasticsearch. The documented 4.1.137.Final and 4.2.17.Final fixes address that report. Netty's follow-up lists 4.1.139.Final or 4.2.19.Final for the related incomplete fix. These are upstream component versions, and release acceptance requires compatible vendor images rather than unchecked replacements inside the vendor archives. [Authlib advisory](https://github.com/authlib/authlib/security/advisories/GHSA-6v38-4h7w-rj9h) · [Netty initial advisory](https://github.com/advisories/GHSA-c4c3-7fpv-j4q5) · [Netty follow-up advisory](https://github.com/netty/netty/security/advisories/GHSA-jp47-57pp-4qpp)

The package inventory distinguishes distro libraries from bundled language dependencies and header packages. For example, the 611 blocking matches in the OpenMetadata ingestion image span 370 distinct advisory IDs. Neo4j has two critical matches attributed to linux-libc-dev. Those are findings in the container package inventory, and applying a host-kernel fix alone would leave that inventory unchanged. The image gate remains strict while upstream digest and compatibility verification are open.

The pgvector image's CVE-2025-68121 finding is in the Go runtime linked into `/usr/local/bin/gosu` (Go 1.24.6). Updating system Go inside the image would leave that binary unchanged. The Go security record identifies fixed 1.24.13 and 1.25.7 releases for the affected maintained branches. A rebuilt vendor artifact and successful database compatibility smoke test are required. The two Neo4j critical header matches are CVE-2026-139120 and CVE-2026-139281 on linux-libc-dev 6.12.118-1. Debian lists the trixie source family as affected. [Go security record](https://pkg.go.dev/vuln/GO-2026-4337) · [Debian kernel source package](https://security-tracker.debian.org/tracker/source-package/linux)

## Redis remediation verified after the reboot

| Redis artifact | High | Critical | Measured result |
| --- | ---: | ---: | --- |
| Existing 7.4.11 on Alpine 3.21 | 3 | 0 | BusyBox 1.37.0-r14 and its two subpackages |
| Official 7.4.12 on Alpine 3.22, digest starting `7f7d30b7fdd0` | 7 | 0 | The three BusyBox matches persisted. Four additional matches affected OpenSSL packages. |
| Patched 7.4.11 candidate, local digest starting `4f416d5fcde2` | 0 | 0 | Upgraded the three affected packages from the signed Alpine repositories. BusyBox reached 1.37.0-r15. An authenticated write, RDB save, restart and read succeeded. |

The comparisons used the same cached Trivy database with no ignored advisories. CI now builds the candidate and includes it in the existing high/critical gate. Development Compose accepts `AXIOS_REDIS_IMAGE` for an explicit rollout. The existing running Redis and the matched capacity fixture retain their original images. The scanned candidate applies only to Redis. [Rebuild recipe](../../infra/Dockerfile.redis) · [Trivy reports and CycloneDX inventories](redis-comparison.zip)

## Security closure: classification, reachability & exception proposals

| Category | Images | Critical / High | Fixable | Disposition |
| --- | --- | ---: | ---: | --- |
| **First-party (remediated)** | `redis` (`7.4.11` patched) | 0C / 0H | 0 | **Closed** (`0H/0C` verified via `infra/Dockerfile.redis`). |
| **First-party (unfixable OS libs)** | `gateway` (0C/53H), `gateway_hardened` (0C/22H), `metadata_adapter` (0C/53H), `voice` (0C/22H), `console` (0C/2H) | 0C / 2–53H | 0 | Zero Python/npm CVEs. `gateway_hardened` (distroless) eliminates 31 `util-linux`/shell OS matches (`53H → 22H`). Remaining advisories are Debian `trixie` shared libraries with `NO_FIX` upstream. |
| **Upstream runtime** | `metadata_server` (0C/6H), `livekit` (0C/15H), `elasticsearch` (8C/182H), `metadata_ingestion` (20C/591H), `postgres` (4C/132H), `neo4j` (2C/129H) | 0–20C / 6–591H | 1–189 | **Release-blocking.** Requires verified upstream vendor image upgrades (Alpine `libssl3`/`libcrypto3`/`busybox`, Go `1.24.13+`/`1.25.7+` in `pgvector` `gosu`, Authlib `1.9.0+`, Netty `4.1.139.Final+`/`4.2.19.Final+`, Neo4j base). |
| **Test-only fixture** | `clickhouse_fixture` (`25.8-alpine`) | 0C / 12H | 12 | Non-production test fixture only; excluded from production deployment manifests. |

### Reachability & time-limited exception proposals (for explicit approval)
- **Reachability:** `console` (`libssl3t64` QUIC advisories `CVE-2026-107494` / `CVE-2026-124709`) sits behind `edge` TLS termination over internal HTTP; `gateway` and `voice` execute non-root (`65532:65532` / `10001`) without `util-linux` privilege escalation paths.
- **Policy:** CI gates in [release-quality.yml](../../.github/workflows/release-quality.yml) remain strict with **zero suppressed advisories**. Time-limited (30-day) exceptions may be submitted for explicit security sign-off **only** for unfixable Debian `trixie` shared-library advisories on `console` (2H), `gateway_hardened` (22H), and `voice` (22H), paired with upstream vendor image upgrades before public release.
