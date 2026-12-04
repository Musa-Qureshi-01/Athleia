# Target-state ERD

The [baseline physical ERD](current-erd.md) supplies the identity, access, governance, tenancy and knowledge relationships retained in the target. The following delta completes the physical model. The [catalog dictionary](dictionary.md) lists every installed table, column, constraint, index, view and table policy.

```mermaid
erDiagram
    tenancy_workspaces ||--o{ assets_registry : scopes
    assets_registry ||--o{ assets_mentions : identifies
    knowledge_entities ||--o| assets_mentions : reviewed_occurrence
    identity_principals ||--o{ assets_mentions : reviewer
    knowledge_documents ||--o{ knowledge_versions : revisions
    knowledge_versions ||--o{ knowledge_chunks : generations
    knowledge_chunks ||--o{ knowledge_entities : identifier_evidence
    knowledge_chunks |o--o{ knowledge_artifacts : version_generation_anchor
    knowledge_chunks ||--o{ knowledge_citations : historical_evidence
    knowledge_messages ||--o{ knowledge_citations : cites
    knowledge_documents ||..o{ knowledge_live_passages : active_revision
    knowledge_chunks ||..o| knowledge_live_passages : active_generation
```

Each registry UUID identifies one reviewed asset in a tenant and workspace. A reviewer selects its site and authoritative local key. Two equal OCR labels can refer to different equipment. The optional binding of a live identifier occurrence to a registry UUID is the first consumer. A source revision can have multiple historical index generations. The live-passage view follows the document pointer and the citation table retains stable chunk IDs. Deleting evidence removes its asset binding and preserves the reusable asset UUID.

## Installed graph projection

```mermaid
erDiagram
    knowledge_documents ||--o| graph_sync : desired_revision
    knowledge_chunks ||--o{ graph_reviews : evidence
    identity_principals ||--o{ graph_reviews : reviewer
    Neo4j_GraphDocument ||--o{ Neo4j_GraphFact : OWNS
    Neo4j_GraphEntity ||--o{ Neo4j_GraphFact : SUBJECT
    Neo4j_GraphEntity ||--o{ Neo4j_GraphFact : OBJECT
```

PostgreSQL scope, evidence IDs and Task 06A asset IDs are copied as typed projection keys. Cross-store references use gated synchronization and live authorization rather than distributed foreign keys. Graphify communities are computed within the returned authorized window. [Graph architecture](../task08/README.md)

## Planned dependencies

```mermaid
flowchart LR
  Identity[Identity and tenancy] --> Assets[Asset identity]
  Identity --> Knowledge[Document and evidence authority]
  Knowledge --> Links[Reviewed asset evidence]
  Assets --> Links
  Assets --> Maint[Maintenance and procedures]
  Assets --> Telemetry[Telemetry event stream]
  Knowledge --> Compliance[Compliance findings]
  Maint --> Cases[Issues and investigations]
  Compliance --> Cases
  Telemetry --> Cases
  Knowledge --> Chat[Conversations]
  Chat --> Voice[Voice sessions]
  Cases --> Delivery[Notifications]
  Connectors[Connector source and mappings] --> Knowledge
  APIs[Authorized domain APIs] --> Agents[Agents and MCP]
```

Solid arrows in the dependency diagram point from prerequisite to consumer. The installed graph service uses the asset and evidence contracts above. The remaining future contracts use typed foreign keys inside one authority and versioned events or authorized lookups across services. [Integration contracts](integration.md)

## Installed foundation relationships

The following domain diagrams and the asset and evidence diagram above cover the installed relationships. Table names carry their schema prefix.

### access

```mermaid
erDiagram
    access_application_entitlements
    access_applications
    access_permissions
    access_role_permissions
    access_roles
    access_applications ||--o{ access_application_entitlements : "application"
    tenancy_tenants ||--o{ access_application_entitlements : "tenant_id"
    access_permissions ||--o{ access_role_permissions : "permission"
    access_roles ||--o{ access_role_permissions : "role"
```

### consumer

```mermaid
erDiagram
    consumer_account_preferences
    consumer_accounts
    consumer_accounts ||--o| consumer_account_preferences : "account_id"
    identity_principals |o--o| consumer_accounts : "principal_id, realm"
```

### governance

Release migration `013_01_authenticated_ingress.sql` adds the `authenticated_edge` policy to the existing `governance.rate_limit_policies` entity. Its IP admission window precedes authentication. Verified principal, account, organization, feature and usage limits still apply after authentication. [Task 13 deployment architecture](../task13/architecture.md)

```mermaid
erDiagram
    governance_audit_events
    governance_rate_limit_policies
    governance_usage_counters
    governance_usage_events
    governance_usage_policies
    identity_principals ||--o{ governance_audit_events : "actor, realm"
    tenancy_tenants |o--o{ governance_audit_events : "tenant_id"
    governance_usage_policies ||--o{ governance_usage_counters : "tenant_id"
    governance_usage_counters ||--o{ governance_usage_events : "tenant_id, window_start"
    tenancy_workspaces ||--o{ governance_usage_events : "tenant_id, workspace_id"
    tenancy_tenants ||--o| governance_usage_policies : "tenant_id"
```

### identity

```mermaid
erDiagram
    identity_auth_realms
    identity_external_identities
    identity_legacy_links
    identity_principals
    identity_sessions
    identity_principals ||--o{ identity_external_identities : "principal_id, realm"
    identity_principals ||--o{ identity_legacy_links : "principal_id, realm"
    identity_auth_realms ||--o{ identity_principals : "realm"
    identity_principals ||--o{ identity_sessions : "principal_id, realm"
```

### knowledge

```mermaid
erDiagram
    knowledge_artifacts
    knowledge_chunks
    knowledge_citations
    knowledge_collections
    knowledge_conversations
    knowledge_documents
    knowledge_edges
    knowledge_entities
    knowledge_external_resources
    knowledge_grants
    knowledge_jobs
    knowledge_messages
    knowledge_models
    knowledge_sources
    knowledge_versions
    knowledge_versions ||--o{ knowledge_artifacts : "tenant_id, workspace_id, version_id"
    knowledge_chunks |o--o{ knowledge_artifacts : "version_id, chunk_id"
    knowledge_models ||--o{ knowledge_chunks : "model_id"
    knowledge_versions ||--o{ knowledge_chunks : "tenant_id, workspace_id, version_id"
    knowledge_chunks |o--o{ knowledge_chunks : "version_id, generation, parent_chunk_id"
    knowledge_chunks ||--o{ knowledge_citations : "tenant_id, workspace_id, chunk_id"
    knowledge_messages ||--o{ knowledge_citations : "tenant_id, workspace_id, message_id"
    identity_principals ||--o{ knowledge_collections : "creator"
    tenancy_workspaces ||--o{ knowledge_collections : "tenant_id, workspace_id"
    identity_principals ||--o{ knowledge_conversations : "owner_id"
    tenancy_workspaces ||--o{ knowledge_conversations : "tenant_id, workspace_id"
    knowledge_versions |o--o{ knowledge_documents : "active_version, active_generation"
    identity_principals ||--o{ knowledge_documents : "creator"
    knowledge_collections |o--o{ knowledge_documents : "tenant_id, workspace_id, collection_id"
    tenancy_workspaces ||--o{ knowledge_documents : "tenant_id, workspace_id"
    knowledge_versions |o--o| knowledge_documents : "tenant_id, workspace_id, id, active_version"
    knowledge_chunks ||--o{ knowledge_edges : "tenant_id, workspace_id, evidence"
    knowledge_entities ||--o{ knowledge_edges : "tenant_id, workspace_id, source_id"
    knowledge_entities ||--o{ knowledge_edges : "tenant_id, workspace_id, target_id"
    knowledge_chunks ||--o{ knowledge_entities : "tenant_id, workspace_id, evidence"
    knowledge_documents ||--o{ knowledge_external_resources : "tenant_id, workspace_id, document_id"
    knowledge_sources ||--o{ knowledge_external_resources : "tenant_id, workspace_id, source_id"
    access_roles |o--o{ knowledge_grants : "org_role"
    identity_principals |o--o{ knowledge_grants : "principal_id"
    knowledge_collections |o--o{ knowledge_grants : "tenant_id, workspace_id, collection_id"
    knowledge_documents |o--o{ knowledge_grants : "tenant_id, workspace_id, document_id"
    knowledge_versions ||--o{ knowledge_jobs : "tenant_id, workspace_id, version_id"
    knowledge_conversations ||--o{ knowledge_messages : "tenant_id, workspace_id, conversation_id"
    identity_principals ||--o{ knowledge_sources : "owner_id"
    tenancy_workspaces ||--o{ knowledge_sources : "tenant_id, workspace_id"
    identity_principals ||--o{ knowledge_versions : "creator"
    knowledge_documents ||--o{ knowledge_versions : "tenant_id, workspace_id, document_id"
```

### organizations

```mermaid
erDiagram
    organizations_invitations
    organizations_memberships
    organizations_organization_settings
    organizations_organizations
    organizations_organizations ||--o{ organizations_invitations : "organization_id"
    access_roles ||--o{ organizations_invitations : "role"
    organizations_organizations ||--o{ organizations_memberships : "organization_id"
    identity_principals |o--o{ organizations_memberships : "principal_id, realm"
    access_roles ||--o{ organizations_memberships : "role"
    organizations_organizations ||--o| organizations_organization_settings : "organization_id"
    identity_principals ||--o{ organizations_organizations : "created_by"
```

### tenancy

```mermaid
erDiagram
    tenancy_tenants
    tenancy_workspaces
    consumer_accounts |o--o| tenancy_tenants : "account_id"
    organizations_organizations |o--o| tenancy_tenants : "organization_id"
    tenancy_tenants ||--o{ tenancy_workspaces : "tenant_id"
```

### Task 09 operations

```mermaid
erDiagram
    assets_registry ||--o{ telemetry_channels : "tenant workspace asset"
    telemetry_channels ||--o{ telemetry_observations : "tenant workspace channel"
    assets_registry ||--o{ maintenance_events : "tenant workspace asset"
    knowledge_chunks |o--o{ maintenance_events : "source evidence"
    telemetry_channels ||--o{ maintenance_assessments : "tenant workspace channel"
    telemetry_observations ||--o{ maintenance_assessments : "window endpoints"
    tenancy_workspaces ||--o{ compliance_requirement_versions : "tenant workspace"
    compliance_requirement_versions ||--o{ compliance_assessments : "pinned revision"
    assets_registry |o--o{ compliance_assessments : "optional scoped asset"
    knowledge_chunks |o--o{ compliance_assessments : "active cited passage"
    compliance_assessments ||--o{ compliance_reviews : "append-only decisions"
    identity_principals ||--o{ compliance_reviews : "reviewer"
```

### Task 10 integrations and workflows

```mermaid
erDiagram
    integrations_mcp_servers ||--o{ integrations_mcp_grants : "tool catalog"
    tenancy_workspaces ||--o{ integrations_mcp_grants : "tenant workspace"
    identity_principals ||--o{ integrations_mcp_grants : "grant owner"
    tenancy_workspaces ||--o{ integrations_oauth_flows : "tenant workspace"
    identity_principals ||--o{ integrations_oauth_flows : "initiator"
    knowledge_sources ||--o| integrations_credentials : "encrypted provider authorization"
    knowledge_sources ||--o{ knowledge_external_resources : "source mapping"
    knowledge_documents ||--o{ knowledge_external_resources : "private synchronized copy"
    tenancy_workspaces ||--o{ integrations_runs : "tenant workspace"
    identity_principals ||--o{ integrations_runs : "initiator"
    integrations_runs ||--o{ integrations_approvals : "checkpoint argument digest"
```

### Task 11 workspace services

Ticket activity retains optional before-and-after assignees, priority and status. In-app notifications record status changes for the reporter and current assignee and recheck evidence access on reads.

```mermaid
erDiagram
    tenancy_workspaces ||--o{ voice_preferences : "tenant workspace"
    identity_principals ||--o{ voice_preferences : "owner"
    knowledge_conversations ||--o| voice_sessions : "saved transcript and expiry"
    identity_principals ||--o{ voice_sessions : "owner"
    tenancy_workspaces ||--o{ issues_tickets : "tenant workspace"
    identity_principals ||--o{ issues_tickets : "reporter and optional assignee"
    assets_registry |o--o{ issues_tickets : "canonical equipment"
    knowledge_versions |o--o{ issues_tickets : "document attachment"
    knowledge_messages |o--o{ issues_tickets : "private assistant evidence"
    compliance_assessments |o--o{ issues_tickets : "optional assessment"
    maintenance_assessments |o--o{ issues_tickets : "optional anomaly"
    issues_tickets ||--o{ issues_comments : "tenant workspace issue"
    issues_tickets ||--o{ issues_activity : "tenant workspace issue"
    tenancy_workspaces ||--o{ notify_preferences : "tenant workspace"
    identity_principals ||--o{ notify_inbox : "recipient"
    tenancy_workspaces ||--o{ notify_inbox : "tenant workspace"
    notify_inbox ||--o| notify_deliveries : "optional email lease"
```

### Task 14 Data Intelligence

```mermaid
erDiagram
    tenancy_workspaces ||--o| integrations_metadata_connections : "tenant workspace"
    integrations_metadata_connections ||--o{ integrations_metadata_credentials : "workspace registration"
    identity_principals ||--o{ integrations_metadata_credentials : "same-email user credential"
    integrations_metadata_connections ||--o{ integrations_metadata_asset_links : "workspace registration"
    assets_registry ||--o{ integrations_metadata_asset_links : "tenant workspace asset"
```

An external metadata UUID in the link table refers to a table in the organization's dedicated OpenMetadata instance. OpenMetadata owns its tables, quality and lineage. [Task 14 ownership and API](../task14/architecture.md)


## Task 14A verification

[The Task 14A static inventory](../task14a/inventory.json) enumerates all 23 SQL migrations. The release CI now selects and replays the latest migration from the migration directory. Task 14A introduced no new schema objects.
