# Service integration contracts

## Identifiers and current APIs

A resource address contains tenant_id, workspace_id and its UUID. Verifiers derive the first two from the authenticated session and validate a caller-selected workspace against tenancy. Store business codes, external IDs, slugs and display names as attributes. An asset UUID persists across renames, new mentions, reindexing and loss of a source. The current registry accepts case-sensitive site and asset keys, each 1–128 ASCII identifier characters. An authoritative site namespace distinguishes two pumps both labeled P-101. Reassignment or merger needs a reviewed operational process with an audit trail.

| Implemented endpoint | Contract |
| --- | --- |
| GET /api/v1/ingest/versions/{id}/identifiers | Returns live, readable identifier occurrences with entity_id, name, chunk_id, generation, page and nullable asset_id. Page with after (last entity UUID) and limit (1–200, default 50). Historical/inaccessible versions return an empty list. |
| PUT /api/v1/ingest/entities/{id}/asset | Body contains site_key and asset_key. Returns asset_id. Requires Documents entitlement, upload permission, a live readable occurrence, and organization.manage or personal account.manage. Repeating the same assignment returns the same UUID. Concurrent assignments to the same key converge. A conflicting assignment returns 409. Invalid keys return 422 and inaccessible mentions return 403. |
| POST /api/v1/retrieve/search | Pass the query and optional document, collection, format and page filters. Use returned chunk_id, version_id, generation, page and offsets as provenance. A retrieval score or display title is never a foreign key. |
| GET /api/v1/ingest/versions/{id}/preview | Returns version-scoped evidence subject to current source access. Historical references can resolve after reindexing. New search and reasoning must revalidate live evidence. |

**Evidence reference.** Within an authority use the scoped chunk FK. Its immutable version identifies the source document. For cross-service references carry tenant_id, workspace_id, document_id, version_id, generation, chunk_id and optional page/start/end. The receiving service resolves these through the authority for each read or dispatch. Persist source offsets relative to the normalized extracted text. Content hashes detect changes and model IDs distinguish vector spaces. A revoked or purged source closes access to its excerpt and derived displays.

## Future service boundaries

The [proposed relational schemas](planned-schemas.md) specify keys, constraints and migration prerequisites for each domain. The first graph projection and its review API have shipped in [Task 08](../task08/README.md). Additional relationship types and downstream applications use the following version-one design contracts. The first implementation of a workflow owns its migration, producer and delivery tests. No broker, future schema or consumer is provisioned by this guide.

| Service | Authoritative proposed resources and dependencies | Cross-service API or event |
| --- | --- | --- |
| Knowledge Graph (installed) | PostgreSQL graph.sync and graph.reviews own synchronization and review. Neo4j GraphFact connects evidence-bearing endpoints to scoped GraphEntity nodes. | Discover and review through the authorized gateway. Use chunk IDs and reviewed asset UUIDs in downstream contracts. |
| Maintenance | procedures, procedure_versions, work_orders and inspections. Reference a scoped asset and a particular procedure version. A procedure revision cites source versions/chunks. | CreateWorkOrder(asset_id, procedure_version_id, request_key). Emit maintenance.inspection.completed.v1. |
| Compliance | Versioned requirements, assessments, findings and finding_evidence. Reference an asset only when applicable and preserve the requirement version on review. | RecordFinding(assessment_id, requirement_version_id, evidence_refs). Emit compliance.finding.opened.v1. |
| Telemetry | Asset channels with units, source clock, quality flags and a stable upstream event key. Samples reference the channel, observed time and ingestion time. | IngestReadings(source_id, external_event_id, channel_id, observed_at, value). Emit telemetry.threshold.crossed.v1. Test partitioning on measured retention and ingest rates. |
| Investigations | Cases own a timeline, participants and evidence links. Typed junctions relate a case to incidents, findings, conversations and assets. | OpenCase(finding_id, request_key). Emit investigation.case.changed.v1. Check both case membership and source visibility. |
| Voice | Sessions reference a private conversation, owning principal, consent and expiry. Segments reference an immutable audio object version and offsets. | AttachTranscript(conversation_id, segment_id). Emit voice.transcript.ready.v1 with identifiers only. |
| Issues | Issues own state, assignee, origin and transition history. Scoped link tables connect assets, investigations or findings as needed. | ChangeIssue(issue_id, expected_revision, transition). Emit issue.status.changed.v1. |
| Notifications | Per-principal subscriptions, delivery ledger and preferences. Each delivery deduplicates by event, recipient and channel. | Consume domain events. Resolve recipient entitlement at delivery. Emit notification.delivery.recorded.v1. |
| MCP | Owned tool catalog, delegated grants, expiry and invocation audit. Each tool has an allowed domain operation. | Invoke the target domain as a scoped principal with a bounded grant and request ID. Never pass database credentials to a tool client. |
| AI Agents | Agent definitions, versioned executions and action receipts. A run references its initiator and optionally a conversation or investigation. | SubmitAction(run_id, tool_id, idempotency_key). Reauthorize before side effects. Emit agent.run.completed.v1. |
| Enterprise integrations | Existing source identities and external mappings. Add a connector-specific sync writer, lease and replay ledger when the first connector is implemented. | ApplyRevision(source_id, external_key, external_revision, expected_checkpoint). Publish integration.sync.completed.v1 after commit. |

## Delivery and synchronization

A future event envelope contains event_id (UUID), event_type (versioned string), occurred_at (UTC instant), tenant_id, workspace_id, aggregate_id, aggregate_revision, producer, correlation_id and a typed payload. A revised entity references the UUID of the authoritative object. Producers allocate monotonically increasing revisions per aggregate in the mutation transaction. Delivery may repeat or arrive out of order. Consumers deduplicate on producer and event_id, detect revision gaps, and recover from a scoped snapshot. Each projection records its consumed revision. Mutable ACLs are resolved again at use. Omit source excerpts, credentials, session identifiers and personal contact details from event payloads.

Introduce a domain-owned transactional outbox in the first migration that has a real external subscriber. Write the mutation and outbox row together, lease delivery work, and record consumer intake plus projection changes in one transaction. Broker availability must not determine document activation or identity provisioning. Downstream services call upstream APIs or consume versioned events. The upstream schema never points back to downstream records.

A connector instance is unique by tenant, workspace, connector type and external installation ID. credential_ref points to a secret-store entry. Rotation updates that reference under the connector owner's authority. The mapping key is (source_id, external_key); revision tokens are opaque. Before advancing a checkpoint, fetch outside the transaction, verify the expected checkpoint, durably apply or enqueue every accepted revision with idempotency, and commit mappings and checkpoint together. Keep tombstones for external deletions until replay has passed them. On revoked credentials stop fetching, preserve the checkpoint, and enforce local document ACLs. Add asset external mappings as a typed table referencing assets.registry when an authoritative equipment connector ships.

## Migration order for new services

1. Deploy the identity, tenancy, knowledge and asset authorities first. The document and active-version pointers form one aggregate and are committed together. Downstream ownership adds no foreign key back into that aggregate.
2. A first connector reuses sources and external_resources. Add sync leases, external asset mappings or an outbox only with the writer that uses them. Introduce governed source receipts before consuming upstream changes.
3. Graph, maintenance/procedure, telemetry and compliance migrations depend on the existing authorities. Each owns its typed evidence associations. Independently deployed services validate references through owner APIs and never depend on synchronous writes in another database.
4. Investigations and issues can consume those events. Store an issue-to-case relationship in the owning domain once, and project backlinks for discovery. Deploy notifications, agent tools and MCP consumers against versioned contracts after their producers. Voice depends on conversation and object retention contracts.
