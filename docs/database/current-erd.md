# Current-state ERD

Captured from the PostgreSQL catalogs after migrations 003–005, before Task 06A. The authority contains 38 base tables, one page view and 30 policies. Each diagram groups foreign keys by the referencing domain. Table names include the schema prefix. An optional parent reflects nullable referencing columns. A unique referencing key limits the child end to one.

## access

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

## consumer

```mermaid
erDiagram
    consumer_account_preferences
    consumer_accounts
    consumer_accounts ||--o| consumer_account_preferences : "account_id"
    identity_principals |o--o| consumer_accounts : "principal_id, realm"
```

## governance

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

## identity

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

## knowledge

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

## organizations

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

## tenancy

```mermaid
erDiagram
    tenancy_tenants
    tenancy_workspaces
    consumer_accounts |o--o| tenancy_tenants : "account_id"
    organizations_organizations |o--o| tenancy_tenants : "organization_id"
    tenancy_tenants ||--o{ tenancy_workspaces : "tenant_id"
```

