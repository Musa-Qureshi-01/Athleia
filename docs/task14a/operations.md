# Verification runbook and planning costs

Use the isolated Axios verification profile with synthetic or approved staging inputs. Keep the ordinary Docker development containers separate from the disposable verification database and Redis. Apply and replay the latest migration before creating the immutable capacity seed. Run the processor, ranking and browser suites separately when they share test fixture setup. Allow production gates to fail without weakening quota or endpoint thresholds. Follow the managed rollback and recovery checklist before any rollout. [Task 13 runbook](../task13/runbook.md)

## Native OpenMetadata quality

OpenMetadata 2.0.10 resolves native TestSuite connector credentials from `source.sourceConfig.config.serviceConnections`, keyed by the actual database service name. An outer `source.serviceConnection` was ignored by this workflow, which fell back to a masked saved connection and caused PostgreSQL authentication failure. The corrected recipe supplies the native per-service field from a read-only mounted workflow file with secret material provisioned by the operator. API password masking remains enabled. Keep the connection secret out of version control, use a dedicated read-only source login, and use a scoped OpenMetadata ingestion identity for managed deployment. [OpenMetadata external quality workflow](https://docs.open-metadata.org/v2.0.x/connectors/database/postgres/yaml)

## Monthly planning estimate

Use the existing 10,000-registration assumption of 200 simultaneous active users, 20 requests/sec normal and 40 requests/sec peak as a planning scenario. A costing example uses two 4-vCPU/8-GiB VMs for the gateway and edge, one for workers, and Supabase Pro with one Medium instance. At list prices that is **$219/month** before backups, Redis, Neo4j, storage, observability, or usage. The calculation uses three $48 VMs and $75 for Supabase ($25 plan plus $60 Medium compute less $10 credit). [DigitalOcean Droplet pricing](https://www.digitalocean.com/pricing/droplets) · [Supabase pricing](https://supabase.com/pricing)

A separate 4-vCPU/8-GiB example VM adds **$48/month per opted-in organization** for OpenMetadata compute. The local metadata stack used about 2.07 GiB at one idle sample in Task 14. This does not size connector peaks, production retention, failover, or per-organization storage. Reserve a separate line item for each of those workloads. [Task 14 runtime footprint](../task14/verification.md)

Add inference cost from billed input, output and cached token counters. Add STT audio minutes, TTS usage, TURN egress, email, backups and on-call delivery from their staging bills. The measured scenarios do not support a production total or a 10,000-user readiness claim.

The disposable quality recipe accepts `AXIOS_OM_QUALITY_CREDENTIAL_FILE`, a private JSON file with `username` and `password` fields for the source login. Mount the generated YAML at the job's read-only configuration path and remove it when the job no longer needs it. The verification script writes fixture outputs under ignored `tmp/task14/`. Use the approved secret manager and a scoped ingestion identity outside this fixture. [Verification recipe](../../tests/release/task14/prepare.py)

## Reproduce the local evidence

Use [fixture preparation](../../tests/release/task14a/prepare_capacity.ps1) with a private verification environment and an isolated output directory. Then run [the progressive comparison](../../tests/release/task14a/progressive.ps1) with a provisioned disposable OpenMetadata environment, the native PostgreSQL connector workflow and a Python interpreter with the worker dependencies. The comparison requires the local Task 14A image tag, clones the immutable seed for each arm and stops increasing load on a failed threshold. Do not run another resource-heavy verification job at the same time.

The finished verification containers were removed individually. The five existing developer services still ran under the single Docker Desktop `axios` group. Docker confirmed the separate outbox assignment and SQL container were untouched. This cleanup retained volumes.
