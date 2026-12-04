# Release blockers

See the [Task 13 release decision](../task13/README.md) for subsequent security and capacity evidence.

| Gate | Owner | State and exit criteria |
| --- | --- | --- |
| Production security and image scans | Platform security | Local scans after base updates report 53 high findings on Gateway, 50 high on Console, and 53 high on Voice. No critical matches or available fixes were listed. Select a remediated base, rescan and sign digest-pinned artifacts. See [verification](verification.md). |
| Tenant and identity signoff | Identity operator | Prove separate staging B2B/B2C WorkOS login, verified callbacks and organization membership revocation. |
| Connector and email signoff | Integration operator | Complete live GitHub and Drive OAuth, consent/revocation and private synchronization. Test SMTP TLS, opted-in delivery and retries using an approved test mailbox. |
| Media and AI provider signoff | AI operations | Select licensed production voices and providers, run multiroom staging acceptance and verify model quotas, spend telemetry and browser continuity. |
| Data-plane resilience | Infrastructure operator | Rehearse managed PostgreSQL/Redis failover, scoped object-store recovery, encrypted PITR and recovery objectives. |
| Edge and deployment availability | Infrastructure operator | Validate external TLS, restrictive egress, health-aware load balancing and outage-free rolling updates. Exercise rollback with approved images and a staged schema. |
| Observability and capacity | On-call owner | Connect paging, build provider and cost dashboards, verify Task 13 mixed-load assumptions and set service objectives from sustained evidence. |
