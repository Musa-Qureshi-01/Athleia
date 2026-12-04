# Task 14B release verification

**Public release decision: NO-GO.** Feature development remains frozen. This task repaired two standalone implementation defects, updated private-service test contracts, corrected the metadata breadcrumb contrast and repeated local release checks. No public deployment occurred.

- [Legacy defects and contracts](regressions.md)
- [Accessibility verification](accessibility.md)
- [Capacity and endpoint profiling](capacity.md)
- [Container findings and release gates](security.md)
- [Authentication & authorization audit](auth-security.md)

The optimized build completed all six isolated short-run 40 RPS acceptance runs (`disabled`, `idle`, `active`, and their repeats) with zero dropped iterations, zero unexpected failures, `39.78–39.92 RPS`, `416.2–513.6 ms` P95, and `1.34–1.98 ms` gateway event-loop P95, including verified concurrent OpenMetadata PostgreSQL ingestion (`Processed records: 4` and `5`, `Errors: 0`). Earlier post-reboot regressions (`27.29–32.62 RPS`) were traced to host/WSL2 resource contention (a crash-looping local `run_services.py` gateway process plus 23 concurrent Docker containers exhausting the 7.46 GiB WSL2 VM) and invalid active-sync runs where the OpenMetadata ingestion container exited prematurely (`Syntax error` from PowerShell 5.1 quoting and `Expired token!`).

Runtime functionality is fully restored across all backend services (`8000`–`8010`, including Maintenance on `8007` after installing pinned `langgraph==0.2.45` and `langchain-core==0.3.86` into `.venv-task03`). Preflight memory/contention checks, OpenMetadata JWT expiry validation, PowerShell 5.1 quoting/UTF-8 fixes, and sync-worker validation were added to [the capacity harness](../../tests/release/compare_capacity.ps1), crash-loop protection was added to [the local service runner](../../run_services.py), and client-side identity/route guards were hardened in [auth-security.md](auth-security.md). Extended 30-minute and 2-hour soaks, 60/100 RPS escalation, and upstream container SBOM advisories independently block public release (`NO-GO`). [Docker Desktop recovery evidence](docker-recovery.md)
