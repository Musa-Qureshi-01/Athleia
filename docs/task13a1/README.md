# Task 13A.1 regression recovery

**NO-GO for public launch.** The Task 13A and final verification images cleared the short 40 RPS arrival-rate gate. The final build also passed a five-minute 20 RPS run with the ingestion worker active. Image-security findings and managed release gates remain open. No public deployment occurred.

- [Controlled comparison and bottlenecks](benchmark.md)
- [Neo4j investigation](graph.md)
- [Security and release verification](verification.md)

Use the [comparison harness](../../tests/release/compare_capacity.ps1) with the disposable fixture and the [Axios verification profile](../../infra/compose.verification.yml). The developer database, Redis, Neo4j and media services use separate containers and storage. The profile shares only the Docker Desktop `axios` group. See the [previous remediation](../task13a/README.md) for the original 26.38 RPS observation and its limitations.
