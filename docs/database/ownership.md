# Domain and ownership matrix

The PostgreSQL schemas below are the system of record for gateway-authorized workflows. Domain ownership names the service responsible for the write protocol. The migration owner creates DDL and owns security-definer functions. The gateway uses the restricted runtime group. The index worker and queue monitor have separate credentials. Adding a service requires an explicit contract and grants for its operations.

| Domain and relations | Writer and business meaning | Readers and boundary |
| --- | --- | --- |
| identity.auth_realms, principals, external_identities, sessions, legacy_links | Identity authority binds verified issuer, realm and subject to a permanent principal. Sessions expire or revoke. Only a reviewed administrative import creates a legacy link. | A principal can read its own profile. The gateway resolves sessions through the existing SQL functions. An email or provider subject alone cannot unify the two realms. |
| organizations.organizations, organization_settings, memberships, invitations | Organizational Service provisions the organization, role-bearing memberships, configuration and expiring invitations. | Owners/admins perform authorized mutations. The organizational realm FK prevents a personal principal becoming a member. |
| consumer.accounts, account_preferences | Identity provisioning creates one evaluation account per evaluation principal. The scoped account owner manages preferences. | Owner only. Personal accounts use the same tenancy and resource tables as organizations. |
| intake.evaluation_requests | The gateway writes public evaluation form submissions through `intake.record_evaluation`. The table has no foreign keys or workspace activity. | The runtime can execute the insert function. It has no direct table access. No read API or messaging workflow is attached. |
| telemetry.channels, observations | Telemetry accepts timestamped observations for reviewed canonical equipment and deduplicates by source event key. | Organization operations entitlement and RLS. Asset source visibility governs channel and observation access. |
| maintenance.events, assessments | Maintenance owns equipment events and advisory analysis tied to typed telemetry observations and model versions. | Organization operations entitlement and RLS. Linked document evidence remains under the Knowledge domain ACL. |
| compliance.requirement_versions, assessments, reviews | Compliance owns immutable requirement revisions, evidence mapping and append-only human review decisions. | Organization operations entitlement and RLS. Members can open assessments, while owners and administrators publish revisions and review. |
| integrations.mcp_servers, mcp_grants, oauth_flows, credentials, runs, approvals | Integration Service owns delegated tool access, provider authorization and checkpoints for bounded workflows. | Organization scope and caller ownership govern reads. The separate MCP transport delegates to the Axios authority. |
| integrations.metadata_connections, metadata_credentials, metadata_asset_links | Integration Service registers optional OpenMetadata workspaces, stores encrypted principal credentials, and binds external table IDs to canonical assets. | RLS enforces the organization entitlement, workspace scope, credential ownership and canonical asset visibility. The external catalog and lineage stay within OpenMetadata. |
| access.roles, permissions, role_permissions, applications, application_entitlements | Migration seeds the RBAC and application catalogs. Governed organization operations amend tenant entitlements. | Gateway resolves role permission and application entitlement separately. |
| tenancy.tenants, workspaces | Provisioning creates scope. A tenant has exactly one organization or one personal account. | Verified principal selects an available tenant and a workspace belonging to it. All resource relationships carry both keys when crossing scope. |
| governance.usage_policies, usage_counters, usage_events, rate_limit_policies, audit_events | Governance owns limits, monthly or configured windows, request-key admission and audit records. Redis enforces transient rate windows. | Restricted gateway SQL charges the durable budget transactionally. Audit access is governed by the organizational permission. |
| knowledge.collections, documents, grants | Document Intelligence owns collection and document lifecycle, creator identity and explicit document or collection grants. | Current membership, visibility, container access and document ACL all participate in discovery. |
| knowledge.versions, jobs | Upload registry owns immutable source locators and digests. Job admission and claim/finish own attempts, leases, stage and activation. | Caller can inspect readable versions/jobs. Only fenced worker operations can publish. The storage backend owns bytes under a version-specific key. |
| knowledge.models, chunks, artifacts, pages | Index writer publishes a generation of chunks, embedding-model identities, source structure and normalized page coordinates. Pages is a view over the version's selected generation. | Retrieval scores compatible vectors. History may access a referenced older chunk while still authorized. Original and derived data share deletion obligations. |
| knowledge.live_passages | Retrieval's read-only contract for currently active document version and generation. | Security-invoker view. Exact, sparse, dense, contextual expansion and evidence reload run through it. No write API. |
| knowledge.entities, edges | The index worker records evidence-local mentions. Historical co-mentions remain available for audit and migration. An extraction or relationship confirmation is distinct from a reviewed asset assignment. | RLS checks live supporting evidence and both graph endpoints. |
| assets.registry, mentions | Asset identity owns permanent UUIDs and reviewed bindings to individual identifier occurrences. A single function checks reviewer authority and performs both inserts atomically. | A runtime reader sees a binding only through its readable, live source. Registry visibility requires at least one such binding. |
| knowledge.conversations, messages, citations | Assistant owns private conversations, ordered idempotent turns and cited chunk IDs. | Chat ownership and evidence ACLs are checked for historical content. Reuse in new inference also requires active-generation evidence. |
| knowledge.sources, external_resources | Existing connector contract owns source identity, owner, opaque configuration/secret references, checkpoint and scoped external-key-to-document mapping. No public synchronization writer exists yet. | Source owner reads metadata. Mapping reads additionally require document access. |
| graph.sync, graph.reviews, Neo4j projection | The document transaction enqueues desired graph revisions. Knowledge Service claims, extracts and synchronizes facts. Authorized reviewers own decisions in PostgreSQL. | The graph worker has fenced RPC access. Only the private Knowledge Service accesses Bolt. Gateway queries revalidate all evidence in the caller’s live workspace. |
| voice.preferences, voice.sessions | The Voice API owns transcript consent and expiry. Saved turns use the existing Assistant conversation and citation contracts. | Owner and workspace RLS. The index worker can call only the bounded expiry function. |
| issues.tickets, issues.comments, issues.activity | Issues API owns the revision-checked lifecycle. Activity is appended in the same transaction. | Source permissions apply to the issue and its comments. Assistant-backed issues are private to their reporter. |
| notify.preferences, notify.inbox, notify.deliveries | Domain triggers publish deduplicated in-app events. Optional email leases are claimed and settled by the existing worker. | RLS restricts inbox and delivery history to the current recipient and visible source. Provider egress receives a generic email only. |
| public legacy tables | Existing service migrations or private repositories retain their data. The Task 03 migration restricted public browser roles and preserved the records. | No Task 06A join, automatic migration or fallback to a legacy authority. Use the service's own API or a reviewed import. |

## Legacy inventory

The dictionary includes every table in the supplied legacy bootstrap. Actual service installations may have only a subset. The legacy intake tables remain part of the form submission workflow. The service-local repositories can be backed by SQLite or separate PostgreSQL deployments.

| Legacy owner | Relations in the bootstrap |
| --- | --- |
| Identity and intake | organizational_users, evolution_accounts, verification_otps, demo_requests, career_applications, contact_inquiries |
| Ingestion | documents, document_versions, processing_jobs |
| Retrieval | retrieval_vector_index, retrieval_bm25_index, retrieval_search_audit |
| Reasoning | reasoning_session, reasoning_trace |
| Knowledge packages | knowledge_packages, knowledge_documents, knowledge_relationships, knowledge_audit_logs |
| Compliance | compliance_scans, compliance_findings |
| Maintenance | equipment_health, maintenance_findings, maintenance_telemetry |
| Assistant | conversations, messages, message_tool_calls, message_citations, message_feedback, user_preferences |
| Notifications | notifications |

Entity IDs in legacy stores may be service-assigned strings. Import by an evidenced source mapping with explicit scope and reconciliation counts. Matching email, title, string ID or printed equipment tag does not prove shared identity. [Reviewed identity cutover](../task03/operations.md) · [Knowledge cutover](../task04/migration.md)
