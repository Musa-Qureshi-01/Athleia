# Task 09 · Asset, Maintenance and Compliance Intelligence

## Local deployment

Apply `010_01_operations.sql` and `010_02_assessment_evidence.sql` after evaluation intake. Restart the gateway. In the Console, sign in to an organization with the operations entitlements, then open Maintenance, Telemetry or Safety & Compliance. Review at least one source identifier in Knowledge Explorer to establish a visible canonical asset. The workspaces display empty states until there are authorized records. The evaluation workspace still uses isolated examples.

The authoritative implementations run as router modules in the existing gateway process. It already verifies WorkOS sessions, selects the tenant and workspace, enforces the route allowlist and Redis request limits, and bounds database concurrency through its restricted connection pool. The service-owned PostgreSQL schemas each hold their own data. The old Maintenance and Compliance endpoints retain their separate legacy repositories and are outside the allowlist for these operations. There is no second telemetry database.

## Data and permissions

- **Assets.** Task 06A's canonical UUID is reused. The asset directory sees an asset through an authorized, active reviewed source. The profile links to exact document versions and Knowledge Explorer's existing Graphify/Neo4j projection. An authorized user can draft an Assistant inquiry about the source history.
- **Telemetry.** Channels have one declared unit and a sensor key. Import accepts a transactional batch of up to 100 UTC-offset timestamps and finite values. Client-supplied origin distinguishes simulated, historical and live-labeled data. Authentication of the individual sensor or connector is outside this version. Each channel event key is unique. Matching replays return the previous ID and conflicting payloads return 409.
- **Maintenance.** Events are append-only inspection, maintenance or failure records. Assessments use the last observation and up to 120 preceding observations of the same channel and origin, including at least 12 prior observations. They retain the observation IDs, model version, median, median absolute deviation, trend and score. A zero-spread baseline is inconclusive. A candidate anomaly calls for review of the source measurement and operating context. It does not certify equipment health or diagnose a fault.
- **Compliance.** Publishing adds an immutable requirement revision and recorded checklist. An assessment pins a single requirement revision and may link a canonical asset and active evidence chunk. An assessment without evidence is a gap. Authorized human reviewers can accept evidence, reject, request remediation or record remediation. Reviews use an expected revision under a transaction lock to resist stale concurrent decisions. The downloadable JSON report rechecks RLS and includes the current source title, version, page, offset, excerpt and up to 100 review entries.
- **Isolation.** Organization viewers can read. Members can submit measurements, record events, and open assessments. Owners and admins publish requirement revisions and review assessments. Tenant/workspace-aware RLS enforces these boundaries in PostgreSQL, including evidence and asset visibility. For an assessment with linked evidence, revoking that evidence removes the assessment and report from the caller's results. Purging the evidence removes its dependent evidence-bearing records via foreign keys. Mutations add entries to the existing governance audit log.
- **Reliability.** Synchronous operations use bounded reads, a five-second statement timeout and a two-second lock timeout. A completed assessment is replayable by request UUID. An interrupted transaction can be retried using the same request. Calculations use a bounded window and require no model service. The existing durable ingestion and graph workers continue to publish document evidence. Scheduled telemetry processing, recurring backfill, sensor connectors and an operational RUL deployment are outside this implementation.

## Gateway API

All routes are under `/api/v1`. Use the existing authenticated organization cookie and workspace selection. Unknown actuation routes are denied.

| Method | Route | Contract |
| --- | --- | --- |
| GET | `maintenance/assets`, `maintenance/assets/{asset}` | Visible canonical assets, authorized sources and timeline. |
| POST | `maintenance/assets/{asset}/events` | Event kind, timestamp, notes, optional chunk UUID and request UUID. |
| GET/POST | `telemetry/channels` | Read channels with optional `?asset=UUID`. Create with asset UUID, sensor key and unit. |
| GET/POST | `telemetry/channels/{channel}/observations` | Read latest 121 observations for `?origin=...`. Submit `{"events":[...]}` with source event key, origin, timestamp and value for each observation. |
| GET/POST | `maintenance/assessments` | List with `?channel=UUID`. Run a bounded advisory check with channel UUID, origin and request UUID. |
| GET/POST | `compliance/requirements` | List and publish versioned regulatory, policy, procedure or control requirements. |
| GET/POST | `compliance/assessments` | List and open evidence-mapping assessments. |
| POST | `compliance/assessments/{id}/reviews` | Expected revision, human decision and reviewer notes. |
| GET | `compliance/assessments/{id}/report` | Authorized advisory evidence and review history. |

## Evaluation

[Salesforce Merlion](https://github.com/salesforce/Merlion) documents model-agnostic anomaly and forecasting evaluation. Its repository is archived. The runtime uses a transparent trailing median deviation check. An attempted scikit-learn experiment stopped at a SciPy DLL blocked by Windows Application Control. The completed offline comparison used NumPy for empirical limits and ridge regression. Dataset provenance is [NASA PCoE](https://www.nasa.gov/intelligent-systems-division/discovery-and-systems-health/pcoe/pcoe-data-set-repository/), with an [archived C-MAPSS copy](https://doi.org/10.5281/zenodo.15346912). The runner takes the inner archive containing `train_FD001.txt`, `test_FD001.txt` and `RUL_FD001.txt`.

```powershell
$env:PYTHONPATH = (Get-Location).Path
python docs/task09/benchmark.py path/to/CMAPSSData.zip
```

Detection labels are a proxy derived from the final 20 cycles of 20 withheld simulated run-to-failure trajectories. The detection comparison uses sensor 7. Lead time is reported only among engines with a true positive. The RUL comparison uses the separate 100-engine FD001 test set and its provided RUL labels. Neither experiment establishes live-asset reliability. Compliance verification uses a controlled document fixture to test exact evidence linkage and access revocation. No real-world regulatory accuracy or compliance certification is claimed.

| FD001 detection method | Precision | Recall | False-alarm rate | Median lead cycles | Engines detected |
| --- | ---: | ---: | ---: | ---: | ---: |
| Trailing median deviation | 31.03% | 2.25% | 0.52% | 3 | 5/20 |
| Percentile limits trained on early cycles | 47.11% | 91.75% | 10.69% | 19 | 20/20 |

| FD001 RUL method | MAE, cycles | RMSE, cycles |
| --- | ---: | ---: |
| Median lifetime minus observed cycles | 31.05 | 39.85 |
| Ridge regression | 26.05 | 31.38 |

The fixed limits caught more degradation cycles and flagged roughly one in ten proxy-negative cycles. The trailing baseline remains a generic point-outlier check because it doesn't require fleet calibration and has low recall for gradual degradation. The ridge result applies to FD001 only. Keep both offline models out of live operations until the target sensor streams and failure labels validate them. Full counts and archive checksum are in [measurements.json](measurements.json).

The disposable database tests verified one authorized compliance passage match, denial of acceptance with no evidence, and removal of report access when the passage became inactive. These are workflow checks on known cases.

| Verification | Result |
| --- | --- |
| Foundation, WorkOS, ingestion and retrieval suites | 48 passed, 9 skipped under their existing integration prerequisites. Includes Task 09 tenant boundaries, duplicate events, data origin separation, review conflicts and archive/restore. |
| Existing Compliance service | 7 passed with the private gateway boundary and isolated SQLite test fixtures. |
| Existing Maintenance service | Collection blocked by Windows Application Control when loading the legacy LangGraph dependency's native UUID extension. |
| Console | Production build and targeted ESLint passed. Mobile browser smoke test passed for asset selection, telemetry chart and compliance queue against fixture responses. |
| Local gateway | Applied both migrations and verified that the assessment report route rejects an unauthenticated request with HTTP 401. |

## Rollback

Roll back the gateway/console deployment and use `database/rollback/010_01_operations.sql` to archive the three schemas with their data and remove runtime schema access and operations grants. Use `database/rollback/restore_010_operations.sql` to restore the archived installation. Reconcile any custom entitlement changes after restoring. Incoming data retention, external synchronization and approved deletion need organization-specific policies before a production rollout.
