# Docker Desktop recovery and remaining checks

The user authorized Docker Desktop restart with explicit graceful shutdown and storage-preservation constraints. Docker's container stop commands timed out for both the five existing development services and the disposable verification stack. Docker Desktop's combined restart also timed out while stopping. The supported separate Desktop stop subsequently returned success. Desktop start launched fresh Windows backend and frontend processes, but the Linux engine did not complete startup before the 100-second deadline. Backend logs continued to report engine ping failures.

A read-only WSL probe reached the Docker guest. Two later commands to stop Desktop gracefully failed, so the guarded fallback did not cycle the WSL guest. Windows app controls could not initialize, which removed the GUI as an alternate way to send the graceful restart request. No containers or volumes were removed and no credentials, environment files or development configuration were changed during the recovery attempt.

Development PostgreSQL, Redis, Neo4j, LiveKit and Voice health could not be reconfirmed. The three Redis and Neo4j regression cases, parser corpus, native OpenMetadata connector and masked quality checks, optimized active-sync repeats and temporary-container cleanup are pending. The prior verified performance and security evidence remains valid within its recorded scope. Long-duration tests remain gated on repeatable short runs. Public release remains **NO-GO**.

## Authorized targeted recovery on 4 December 2026

| Host-side check, around 12:03 IST | Observed result |
| --- | --- |
| `wsl --terminate docker-desktop` | Exit 0. Windows reported that the operation completed successfully. This was the only distribution targeted. |
| `docker desktop start --timeout 120` | Exit 0 with `Docker Desktop is already running`. This did not confirm a fresh Windows process launch. |
| `wsl --list --running --quiet` | Listed `docker-desktop` again. |
| `docker --context desktop-linux version --format '{{.Server.Version}}'` | Host-side exit 1. The Desktop Linux named pipe returned `500 Internal Server Error` on `/v1.56/version`. No server version was returned. |
| Windows backend log | Repeated `GET /ping` requests to the internal engine endpoint closed after approximately one second each with `context deadline exceeded`, including at 12:03:54–12:03:57 IST. |

Recovery stopped at the engine health gate. The HTTP response and log establish that the Desktop backend could not obtain an engine response. They do not establish a database fault or a Docker API version mismatch.

No development container was recreated, no distribution was unregistered, and no volume, virtual disk, credential or service configuration was modified by a recovery command. Database recovery logs, record integrity, configured credentials and Voice health could not be verified after termination. The three regressions, parser evaluation, native OpenMetadata workflows, active-sync capacity runs and temporary-container cleanup were not executed in this attempt. The short-run gate for soak testing remains open.

## Verification after the Windows restart

Windows reported a boot time of 12:07:24 IST on 4 December 2026. Both WSL 2 guests initially showed stopped. Opening Docker Desktop brought up its Linux engine, version 29.8.2, with 16 logical CPUs and 8,009,207,808 bytes of memory. The container, network and volume inventories were captured before starting either stopped Axios service. PostgreSQL, Redis and Neo4j had restarted automatically. The existing LiveKit and Voice containers were started in place.

| Component | Post-restart evidence |
| --- | --- |
| PostgreSQL | WAL redo and its recovery checkpoint completed. The server accepted a password-authenticated TCP connection to `axios_console` and reported recovery complete. A full logical dump completed. The database contained two principals, seven application definitions, zero knowledge documents and zero indexes marked invalid. |
| Redis | Loaded its existing RDB and reported zero keys loaded or expired. Authenticated PING returned PONG and DBSIZE returned 0. |
| Neo4j | Startup completed, Bolt came online and an authenticated default-database traversal counted zero nodes. The Compose health check passed. |
| LiveKit and Voice | LiveKit returned HTTP 200 on its local endpoint. The worker registered and its health endpoint returned agent name `axios-voice`. This check did not place a provider-backed voice call. |

The development PostgreSQL mount was `axios-local-auth-postgres`, Neo4j used `axios-knowledge_graph-data`, and Redis used its existing anonymous volume. The preserved credentials worked for all three database checks. Pre-outage row, node and key counts were unavailable, so the results establish readability and the observed contents, not a record-by-record comparison. A physical index verification with `pg_amcheck` could not run because the development database lacks the amcheck extension. No extension was installed during verification.
