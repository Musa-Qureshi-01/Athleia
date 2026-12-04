# Task 12 release infrastructure

The release candidate adds a staged Console and API Gateway deployment, a repeatable migration runner, operational telemetry and release gates. This document set records the deployment inputs and separates exercised controls from release blockers.

| Deliverable | Reference |
| --- | --- |
| Release topology, workload placement and environment contracts | [Architecture](architecture.md) |
| Sizing model and measurement scope | [Capacity](capacity.md) |
| OWASP-aligned control review and provider prerequisites | [Security](security.md) |
| Metrics, traces, logs, SLOs and alert thresholds | [Observability](observability.md) |
| Deploy, migrate, roll back, restore and respond to incidents | [Runbooks](runbooks.md) |
| Actual fixture, load and recovery results | [Verification](verification.md) |
| Owner and exit criteria for each remaining blocker | [Release blockers](release-blockers.md) |

The audit used the original [system architecture](../../README.md), Console rollout, [master ERD](../database/master-erd.md) and the [Task 11B service inventory](../task11b/README.md). Persistent identity, evidence, workflows and queues remain in PostgreSQL. RLS and resource ACLs continue to govern expensive or optional providers.
