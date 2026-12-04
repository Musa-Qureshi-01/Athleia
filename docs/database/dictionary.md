# Database dictionary

Generated from the PostgreSQL catalog on the migrated legacy installation. The public relations appear only when the legacy bootstrap was installed. The [ownership matrix](ownership.md) gives business meanings and writers. UUID columns named tenant_id and workspace_id identify the authorization scope. Dates with time zone represent instants. Source offsets count normalized characters. Storage sizes are bytes. Generated vector columns and search projections derive from source evidence. The [Neo4j property dictionary](../task08/README.md#graph-model) covers the separate graph projection.

The ACL entries use PostgreSQL privilege notation. The owner has implicit privileges. An empty application ACL on a table grants no additional runtime privileges. Primary and unique constraints create backing indexes. Standalone indexes are listed separately. Views follow their underlying relations' policies when using security_invoker.

## access.application_entitlements

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | no | — | — |
| `application` | `text` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `application_entitlements_application_fkey` — `FOREIGN KEY (application) REFERENCES access.applications(slug)`
- `application_entitlements_tenant_id_fkey` — `FOREIGN KEY (tenant_id) REFERENCES tenancy.tenants(id)`
- `application_entitlements_pkey` — `PRIMARY KEY (tenant_id, application)`

Policies

- `catalog_scope` SELECT for axios_runtime using `((tenant_id = tenancy.selected()) AND access.allowed('workspace.read'::text))`

## access.applications

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `slug` | `text` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `applications_pkey` — `PRIMARY KEY (slug)`

## access.permissions

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `permission` | `text` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `permissions_pkey` — `PRIMARY KEY (permission)`

## access.role_permissions

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `role` | `text` | no | — | — |
| `permission` | `text` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `role_permissions_permission_fkey` — `FOREIGN KEY (permission) REFERENCES access.permissions(permission)`
- `role_permissions_role_fkey` — `FOREIGN KEY (role) REFERENCES access.roles(role)`
- `role_permissions_pkey` — `PRIMARY KEY (role, permission)`

Policies

- `role_catalog` SELECT for axios_runtime using `true`

## access.roles

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `role` | `text` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `roles_pkey` — `PRIMARY KEY (role)`

## assets.mentions

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `entity_id` | `uuid` | no | — | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `asset_id` | `uuid` | no | — | — |
| `reviewer_id` | `uuid` | no | — | — |
| `reviewed_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `mentions_reviewer_id_fkey` — `FOREIGN KEY (reviewer_id) REFERENCES identity.principals(id)`
- `mentions_tenant_id_workspace_id_asset_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, asset_id) REFERENCES assets.registry(tenant_id, workspace_id, id)`
- `mentions_tenant_id_workspace_id_entity_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, entity_id) REFERENCES knowledge.entities(tenant_id, workspace_id, id) ON DELETE CASCADE`
- `mentions_pkey` — `PRIMARY KEY (entity_id)`

Additional indexes

- `assets.mentions_asset` — `CREATE INDEX mentions_asset ON assets.mentions USING btree (asset_id)`

Policies

- `reviewed_evidence` SELECT for axios_runtime using `((tenant_id = ( SELECT tenancy.selected() AS selected)) AND (workspace_id = ( SELECT knowledge.space() AS space)) AND (EXISTS ( SELECT    FROM knowledge.entities n   WHERE (n.id = mentions.entity_id))))`

## assets.registry

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `site_key` | `text` | no | — | — |
| `asset_key` | `text` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `registry_asset_key_check` — `CHECK ((asset_key ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$'::text))`
- `registry_site_key_check` — `CHECK ((site_key ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$'::text))`
- `registry_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `registry_pkey` — `PRIMARY KEY (id)`
- `registry_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`
- `registry_tenant_id_workspace_id_site_key_asset_key_key` — `UNIQUE (tenant_id, workspace_id, site_key, asset_key)`

Policies

- `evidenced_asset` SELECT for axios_runtime using `((tenant_id = ( SELECT tenancy.selected() AS selected)) AND (workspace_id = ( SELECT knowledge.space() AS space)) AND (EXISTS ( SELECT    FROM assets.mentions m   WHERE (m.asset_id = registry.id))))`

## compliance.assessments

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `requirement_id` | `uuid` | no | — | — |
| `asset_id` | `uuid` | yes | — | — |
| `chunk_id` | `uuid` | yes | — | — |
| `request_id` | `uuid` | no | — | — |
| `gap` | `text` | no | — | — |
| `risk` | `text` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `assessments_check` — `CHECK (((chunk_id IS NULL) = (gap = 'evidence_missing'::text)))`
- `assessments_gap_check` — `CHECK ((gap = ANY (ARRAY['evidence_missing'::text, 'evidence_submitted'::text])))`
- `assessments_risk_check` — `CHECK ((risk = ANY (ARRAY['unclassified'::text, 'low'::text, 'medium'::text, 'high'::text])))`
- `assessments_chunk_id_fkey` — `FOREIGN KEY (chunk_id) REFERENCES knowledge.chunks(id) ON DELETE CASCADE`
- `assessments_tenant_id_workspace_id_asset_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, asset_id) REFERENCES assets.registry(tenant_id, workspace_id, id)`
- `assessments_tenant_id_workspace_id_requirement_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, requirement_id) REFERENCES compliance.requirement_versions(tenant_id, workspace_id, id)`
- `assessments_pkey` — `PRIMARY KEY (id)`
- `assessments_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`
- `assessments_tenant_id_workspace_id_request_id_key` — `UNIQUE (tenant_id, workspace_id, request_id)`

Additional indexes

- `compliance.compliance_assessment_scope` — `CREATE INDEX compliance_assessment_scope ON compliance.assessments USING btree (tenant_id, workspace_id, created_at DESC, id)`
- `compliance.compliance_assessment_source` — `CREATE INDEX compliance_assessment_source ON compliance.assessments USING btree (chunk_id)`

Policies

- `scoped_insert` INSERT for axios_runtime with check `(access.operations_scope('compliance'::text, tenant_id, workspace_id, 'operations.write'::text) AND (EXISTS ( SELECT    FROM compliance.requirement_versions r   WHERE (r.id = assessments.requirement_id))) AND ((asset_id IS NULL) OR (EXISTS ( SELECT    FROM assets.registry a   WHERE (a.id = assessments.asset_id)))) AND ((chunk_id IS NULL) OR knowledge.live_chunk(chunk_id)))`
- `scoped_read` SELECT for axios_runtime using `(access.operations_scope('compliance'::text, tenant_id, workspace_id, 'operations.read'::text) AND (EXISTS ( SELECT    FROM compliance.requirement_versions r   WHERE (r.id = assessments.requirement_id))) AND ((asset_id IS NULL) OR (EXISTS ( SELECT    FROM assets.registry a   WHERE (a.id = assessments.asset_id)))) AND ((chunk_id IS NULL) OR knowledge.live_chunk(chunk_id)))`

## compliance.requirement_versions

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `requirement_key` | `text` | no | — | — |
| `revision` | `text` | no | — | — |
| `title` | `text` | no | — | — |
| `checklist` | `text` | no | — | — |
| `kind` | `text` | no | — | — |
| `source_reference` | `text` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `requirement_versions_checklist_check` — `CHECK (((char_length(checklist) >= 1) AND (char_length(checklist) <= 4000)))`
- `requirement_versions_kind_check` — `CHECK ((kind = ANY (ARRAY['regulatory'::text, 'policy'::text, 'procedure'::text, 'control'::text])))`
- `requirement_versions_requirement_key_check` — `CHECK (((char_length(requirement_key) >= 1) AND (char_length(requirement_key) <= 100)))`
- `requirement_versions_revision_check` — `CHECK (((char_length(revision) >= 1) AND (char_length(revision) <= 60)))`
- `requirement_versions_source_reference_check` — `CHECK (((char_length(source_reference) >= 1) AND (char_length(source_reference) <= 300)))`
- `requirement_versions_title_check` — `CHECK (((char_length(title) >= 1) AND (char_length(title) <= 160)))`
- `requirement_versions_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `requirement_versions_pkey` — `PRIMARY KEY (id)`
- `requirement_versions_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`
- `requirement_versions_tenant_id_workspace_id_requirement_key_key` — `UNIQUE (tenant_id, workspace_id, requirement_key, revision)`

Policies

- `scoped_insert` INSERT for axios_runtime with check `(access.operations_scope('compliance'::text, tenant_id, workspace_id, 'operations.review'::text) AND true)`
- `scoped_read` SELECT for axios_runtime using `(access.operations_scope('compliance'::text, tenant_id, workspace_id, 'operations.read'::text) AND true)`

## compliance.reviews

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `assessment_id` | `uuid` | no | — | — |
| `revision` | `integer` | no | — | — |
| `requester` | `uuid` | no | `identity.actor()` | — |
| `outcome` | `text` | no | — | — |
| `note` | `text` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `reviews_note_check` — `CHECK (((char_length(note) >= 1) AND (char_length(note) <= 2000)))`
- `reviews_outcome_check` — `CHECK ((outcome = ANY (ARRAY['accepted'::text, 'rejected'::text, 'remediation_required'::text, 'remediated'::text])))`
- `reviews_revision_check` — `CHECK ((revision > 0))`
- `reviews_requester_fkey` — `FOREIGN KEY (requester) REFERENCES identity.principals(id)`
- `reviews_tenant_id_workspace_id_assessment_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, assessment_id) REFERENCES compliance.assessments(tenant_id, workspace_id, id) ON DELETE CASCADE`
- `reviews_pkey` — `PRIMARY KEY (id)`
- `reviews_assessment_id_revision_key` — `UNIQUE (assessment_id, revision)`

Policies

- `scoped_insert` INSERT for axios_runtime with check `(access.operations_scope('compliance'::text, tenant_id, workspace_id, 'operations.review'::text) AND (EXISTS ( SELECT    FROM compliance.assessments a   WHERE (a.id = reviews.assessment_id))))`
- `scoped_read` SELECT for axios_runtime using `(access.operations_scope('compliance'::text, tenant_id, workspace_id, 'operations.read'::text) AND (EXISTS ( SELECT    FROM compliance.assessments a   WHERE (a.id = reviews.assessment_id))))`

## consumer.account_preferences

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `account_id` | `uuid` | no | — | — |
| `preferences` | `jsonb` | no | `'{}'::jsonb` | `{axios_runtime=w/postgres}` |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `account_preferences_preferences_check` — `CHECK ((jsonb_typeof(preferences) = 'object'::text))`
- `account_preferences_account_id_fkey` — `FOREIGN KEY (account_id) REFERENCES consumer.accounts(id)`
- `account_preferences_pkey` — `PRIMARY KEY (account_id)`

Policies

- `own_preferences` ALL for axios_runtime using `(account_id IN ( SELECT a.account_id    FROM tenancy.available() a(tenant_id, organization_id, account_id, role, policy_version)   WHERE (a.tenant_id = tenancy.selected())))` with check `(account_id IN ( SELECT a.account_id    FROM tenancy.available() a(tenant_id, organization_id, account_id, role, policy_version)   WHERE (a.tenant_id = tenancy.selected())))`

## consumer.accounts

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `principal_id` | `uuid` | no | — | — |
| `realm` | `text` | yes | `generated 'evaluation'::text` | — |
| `classification` | `text` | no | `'evaluation'::text` | — |
| `status` | `text` | no | `'active'::text` | — |
| `plan` | `text` | no | `'evaluation'::text` | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `updated_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `accounts_classification_check` — `CHECK ((classification = 'evaluation'::text))`
- `accounts_status_check` — `CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text, 'closed'::text])))`
- `accounts_principal_id_realm_fkey` — `FOREIGN KEY (principal_id, realm) REFERENCES identity.principals(id, realm)`
- `accounts_pkey` — `PRIMARY KEY (id)`
- `accounts_principal_id_key` — `UNIQUE (principal_id)`

## governance.audit_events

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `actor` | `uuid` | no | — | — |
| `realm` | `text` | no | — | — |
| `tenant_id` | `uuid` | yes | — | — |
| `operation` | `text` | no | — | — |
| `target` | `text` | no | — | — |
| `outcome` | `text` | no | — | — |
| `request_id` | `uuid` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `audit_events_actor_realm_fkey` — `FOREIGN KEY (actor, realm) REFERENCES identity.principals(id, realm)`
- `audit_events_tenant_id_fkey` — `FOREIGN KEY (tenant_id) REFERENCES tenancy.tenants(id)`
- `audit_events_pkey` — `PRIMARY KEY (id)`

Additional indexes

- `governance.audit_tenant_time` — `CREATE INDEX audit_tenant_time ON governance.audit_events USING btree (tenant_id, created_at DESC)`

Policies

- `audit_scope` SELECT for axios_runtime using `((tenant_id = tenancy.selected()) AND access.allowed('audit.read'::text))`

## governance.rate_limit_policies

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `category` | `text` | no | — | — |
| `max_requests` | `integer` | no | — | — |
| `seconds` | `integer` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `rate_limit_policies_max_requests_check` — `CHECK ((max_requests > 0))`
- `rate_limit_policies_seconds_check` — `CHECK ((seconds > 0))`
- `rate_limit_policies_pkey` — `PRIMARY KEY (category)`

Policies

- `rate_configuration` SELECT for axios_runtime using `true`

## governance.usage_counters

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | no | — | — |
| `window_start` | `timestamp with time zone` | no | — | — |
| `used` | `integer` | no | `0` | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `usage_counters_used_check` — `CHECK ((used >= 0))`
- `usage_counters_tenant_id_fkey` — `FOREIGN KEY (tenant_id) REFERENCES governance.usage_policies(tenant_id)`
- `usage_counters_pkey` — `PRIMARY KEY (tenant_id, window_start)`

## governance.usage_events

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `request_key` | `uuid` | no | — | — |
| `operation` | `text` | no | — | — |
| `fingerprint` | `text` | no | — | — |
| `window_start` | `timestamp with time zone` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `usage_events_tenant_id_window_start_fkey` — `FOREIGN KEY (tenant_id, window_start) REFERENCES governance.usage_counters(tenant_id, window_start)`
- `usage_events_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `usage_events_pkey` — `PRIMARY KEY (tenant_id, request_key)`

## governance.usage_policies

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | no | — | — |
| `query_limit` | `integer` | no | — | — |
| `window_seconds` | `integer` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `usage_policies_query_limit_check` — `CHECK ((query_limit >= 0))`
- `usage_policies_window_seconds_check` — `CHECK ((window_seconds > 0))`
- `usage_policies_tenant_id_fkey` — `FOREIGN KEY (tenant_id) REFERENCES tenancy.tenants(id)`
- `usage_policies_pkey` — `PRIMARY KEY (tenant_id)`

## graph.reviews

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `chunk_id` | `uuid` | no | — | — |
| `fact_id` | `uuid` | no | — | — |
| `decision` | `text` | no | — | — |
| `reviewer` | `uuid` | no | — | — |
| `reviewed_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `reviews_decision_check` — `CHECK ((decision = ANY (ARRAY['accepted'::text, 'rejected'::text])))`
- `reviews_reviewer_fkey` — `FOREIGN KEY (reviewer) REFERENCES identity.principals(id)`
- `reviews_tenant_id_workspace_id_chunk_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, chunk_id) REFERENCES knowledge.chunks(tenant_id, workspace_id, id) ON DELETE CASCADE`
- `reviews_pkey` — `PRIMARY KEY (chunk_id, fact_id)`

Policies

- `visible_review` SELECT for axios_runtime using `knowledge.live_chunk(chunk_id)`

## graph.sync

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `document_id` | `uuid` | no | — | — |
| `revision` | `bigint` | no | `1` | — |
| `applied` | `bigint` | no | `0` | — |
| `token` | `uuid` | yes | — | — |
| `available_at` | `timestamp with time zone` | no | `now()` | — |
| `attempts` | `integer` | no | `0` | — |
| `last_error` | `text` | yes | — | — |

Table ACL `owner default`.

Constraints

- `sync_check` — `CHECK ((applied <= revision))`
- `sync_document_id_fkey` — `FOREIGN KEY (document_id) REFERENCES knowledge.documents(id)`
- `sync_pkey` — `PRIMARY KEY (document_id)`

Additional indexes

- `graph.sync_ready` — `CREATE INDEX sync_ready ON graph.sync USING btree (available_at, document_id) WHERE ((applied < revision) AND (attempts < 8))`

## identity.auth_realms

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `realm` | `text` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `auth_realms_realm_check` — `CHECK ((realm = ANY (ARRAY['organizational'::text, 'evaluation'::text])))`
- `auth_realms_pkey` — `PRIMARY KEY (realm)`

## identity.external_identities

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `realm` | `text` | no | — | — |
| `issuer` | `text` | no | — | — |
| `subject` | `text` | no | — | — |
| `principal_id` | `uuid` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `external_identities_principal_id_realm_fkey` — `FOREIGN KEY (principal_id, realm) REFERENCES identity.principals(id, realm)`
- `external_identities_pkey` — `PRIMARY KEY (realm, issuer, subject)`

## identity.legacy_links

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `source_table` | `text` | no | — | — |
| `source_id` | `text` | no | — | — |
| `realm` | `text` | no | — | — |
| `principal_id` | `uuid` | no | — | — |
| `evidence_ref` | `text` | no | — | — |
| `linked_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `legacy_links_check` — `CHECK (((source_table = 'organizational_users'::text) = (realm = 'organizational'::text)))`
- `legacy_links_evidence_ref_check` — `CHECK ((length(evidence_ref) > 0))`
- `legacy_links_source_table_check` — `CHECK ((source_table = ANY (ARRAY['organizational_users'::text, 'evolution_accounts'::text])))`
- `legacy_links_principal_id_realm_fkey` — `FOREIGN KEY (principal_id, realm) REFERENCES identity.principals(id, realm)`
- `legacy_links_pkey` — `PRIMARY KEY (source_table, source_id)`

## identity.principals

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `realm` | `text` | no | — | — |
| `email` | `text` | no | — | — |
| `active` | `boolean` | no | `true` | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `principals_realm_fkey` — `FOREIGN KEY (realm) REFERENCES identity.auth_realms(realm)`
- `principals_pkey` — `PRIMARY KEY (id)`
- `principals_id_realm_key` — `UNIQUE (id, realm)`

Policies

- `own_identity` SELECT for axios_runtime using `(id = identity.actor())`

## identity.sessions

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `realm` | `text` | no | — | — |
| `sid` | `text` | no | — | — |
| `principal_id` | `uuid` | no | — | — |
| `expires_at` | `timestamp with time zone` | no | — | — |
| `revoked` | `boolean` | no | `false` | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `sessions_principal_id_realm_fkey` — `FOREIGN KEY (principal_id, realm) REFERENCES identity.principals(id, realm)`
- `sessions_pkey` — `PRIMARY KEY (realm, sid)`

## intake.evaluation_requests

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `full_name` | `text` | no | — | — |
| `email` | `text` | no | — | — |
| `phone` | `text` | no | — | — |
| `company_or_description` | `text` | no | — | — |
| `email_consent` | `boolean` | no | — | — |
| `contact_consent` | `boolean` | no | `false` | — |
| `submitted_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `evaluation_requests_company_or_description_check` — `CHECK (((char_length(btrim(company_or_description)) >= 1) AND (char_length(btrim(company_or_description)) <= 160)))`
- `evaluation_requests_email_check` — `CHECK (((char_length(email) >= 3) AND (char_length(email) <= 254)))`
- `evaluation_requests_email_consent_check` — `CHECK (email_consent)`
- `evaluation_requests_full_name_check` — `CHECK (((char_length(btrim(full_name)) >= 1) AND (char_length(btrim(full_name)) <= 120)))`
- `evaluation_requests_phone_check` — `CHECK ((phone ~ '^\+[1-9][0-9]{6,14}$'::text))`
- `evaluation_requests_pkey` — `PRIMARY KEY (id)`

## integrations.approvals

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `run_id` | `uuid` | no | — | — |
| `owner_id` | `uuid` | no | — | — |
| `step` | `integer` | no | — | — |
| `argument_digest` | `text` | no | — | `{axios_runtime=w/postgres}` |
| `expires_at` | `timestamp with time zone` | no | `(now() + '00:10:00'::interval)` | `{axios_runtime=w/postgres}` |
| `consumed` | `boolean` | no | `false` | `{axios_runtime=w/postgres}` |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `approvals_argument_digest_check` — `CHECK ((argument_digest ~ '^[0-9a-f]{64}$'::text))`
- `approvals_step_check` — `CHECK (((step >= 0) AND (step <= 3)))`
- `approvals_owner_id_fkey` — `FOREIGN KEY (owner_id) REFERENCES identity.principals(id)`
- `approvals_tenant_id_workspace_id_run_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, run_id) REFERENCES integrations.runs(tenant_id, workspace_id, id)`
- `approvals_pkey` — `PRIMARY KEY (run_id, step)`

Policies

- `caller_scope` ALL for axios_runtime using `integrations.own(tenant_id, workspace_id, owner_id)` with check `integrations.own(tenant_id, workspace_id, owner_id)`

## integrations.credentials

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `source_id` | `uuid` | no | — | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `owner_id` | `uuid` | no | — | — |
| `ciphertext` | `bytea` | no | — | `{axios_runtime=w/postgres}` |
| `expires_at` | `timestamp with time zone` | no | — | `{axios_runtime=w/postgres}` |
| `last_verified` | `timestamp with time zone` | yes | — | `{axios_runtime=w/postgres}` |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ard/postgres}`.

Constraints

- `credentials_owner_id_fkey` — `FOREIGN KEY (owner_id) REFERENCES identity.principals(id)`
- `credentials_tenant_id_workspace_id_source_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, source_id) REFERENCES knowledge.sources(tenant_id, workspace_id, id)`
- `credentials_pkey` — `PRIMARY KEY (source_id)`

Policies

- `caller_scope` ALL for axios_runtime using `integrations.own(tenant_id, workspace_id, owner_id)` with check `integrations.own(tenant_id, workspace_id, owner_id)`

## integrations.mcp_grants

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | `{axios_runtime=r/postgres}` |
| `tenant_id` | `uuid` | no | — | `{axios_runtime=r/postgres}` |
| `workspace_id` | `uuid` | no | — | `{axios_runtime=r/postgres}` |
| `owner_id` | `uuid` | no | — | `{axios_runtime=r/postgres}` |
| `server_id` | `text` | no | — | `{axios_runtime=r/postgres}` |
| `digest` | `text` | no | — | — |
| `session_id` | `text` | no | — | — |
| `issuer` | `text` | no | — | — |
| `subject` | `text` | no | — | — |
| `tools` | `text[]` | no | — | `{axios_runtime=r/postgres}` |
| `expires_at` | `timestamp with time zone` | no | — | `{axios_runtime=r/postgres}` |
| `revoked_at` | `timestamp with time zone` | yes | — | `{axios_runtime=rw/postgres}` |
| `created_at` | `timestamp with time zone` | no | `now()` | `{axios_runtime=r/postgres}` |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=a/postgres}`.

Constraints

- `mcp_grants_digest_check` — `CHECK ((digest ~ '^[0-9a-f]{64}$'::text))`
- `mcp_grants_tools_check` — `CHECK (((cardinality(tools) >= 1) AND (cardinality(tools) <= 4)))`
- `mcp_grants_owner_id_fkey` — `FOREIGN KEY (owner_id) REFERENCES identity.principals(id)`
- `mcp_grants_server_id_fkey` — `FOREIGN KEY (server_id) REFERENCES integrations.mcp_servers(id)`
- `mcp_grants_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `mcp_grants_pkey` — `PRIMARY KEY (id)`
- `mcp_grants_digest_key` — `UNIQUE (digest)`

Additional indexes

- `integrations.mcp_grants_owner` — `CREATE INDEX mcp_grants_owner ON integrations.mcp_grants USING btree (tenant_id, workspace_id, owner_id, created_at DESC)`

Policies

- `grant_owner` ALL for axios_runtime using `integrations.own(tenant_id, workspace_id, owner_id)` with check `(integrations.own(tenant_id, workspace_id, owner_id) AND (expires_at <= (now() + '01:00:00'::interval)))`

## integrations.mcp_servers

Base table · RLS off.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `text` | no | — | — |
| `label` | `text` | no | — | — |
| `transport` | `text` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `mcp_servers_transport_check` — `CHECK ((transport = 'streamable_http'::text))`
- `mcp_servers_pkey` — `PRIMARY KEY (id)`

## integrations.oauth_flows

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `owner_id` | `uuid` | no | — | — |
| `provider` | `text` | no | — | — |
| `target` | `text` | no | — | — |
| `session_id` | `text` | no | — | — |
| `nonce_digest` | `text` | no | — | — |
| `secret` | `bytea` | no | — | — |
| `consumed` | `boolean` | no | `false` | `{axios_runtime=w/postgres}` |
| `expires_at` | `timestamp with time zone` | no | `(now() + '00:10:00'::interval)` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ard/postgres}`.

Constraints

- `oauth_flows_provider_check` — `CHECK ((provider = ANY (ARRAY['github'::text, 'google-drive'::text])))`
- `oauth_flows_target_check` — `CHECK (((length(target) >= 1) AND (length(target) <= 400)))`
- `oauth_flows_owner_id_fkey` — `FOREIGN KEY (owner_id) REFERENCES identity.principals(id)`
- `oauth_flows_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `oauth_flows_pkey` — `PRIMARY KEY (id)`
- `oauth_flows_nonce_digest_key` — `UNIQUE (nonce_digest)`

Additional indexes

- `integrations.oauth_owner_expiry` — `CREATE INDEX oauth_owner_expiry ON integrations.oauth_flows USING btree (owner_id, expires_at)`

Policies

- `caller_scope` ALL for axios_runtime using `integrations.own(tenant_id, workspace_id, owner_id)` with check `integrations.own(tenant_id, workspace_id, owner_id)`

## integrations.runs

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `owner_id` | `uuid` | no | — | — |
| `request_id` | `uuid` | no | — | — |
| `steps` | `jsonb` | no | — | — |
| `next_step` | `integer` | no | `0` | `{axios_runtime=w/postgres}` |
| `receipts` | `jsonb` | no | `'[]'::jsonb` | `{axios_runtime=w/postgres}` |
| `state` | `text` | no | `'ready'::text` | `{axios_runtime=w/postgres}` |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `runs_next_step_check` — `CHECK (((next_step >= 0) AND (next_step <= 4)))`
- `runs_receipts_check` — `CHECK (((jsonb_typeof(receipts) = 'array'::text) AND (jsonb_array_length(receipts) <= 4)))`
- `runs_state_check` — `CHECK ((state = ANY (ARRAY['ready'::text, 'awaiting_approval'::text, 'completed'::text, 'cancelled'::text])))`
- `runs_steps_check` — `CHECK (((jsonb_typeof(steps) = 'array'::text) AND ((jsonb_array_length(steps) >= 1) AND (jsonb_array_length(steps) <= 4))))`
- `runs_owner_id_fkey` — `FOREIGN KEY (owner_id) REFERENCES identity.principals(id)`
- `runs_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `runs_pkey` — `PRIMARY KEY (id)`
- `runs_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`
- `runs_tenant_id_workspace_id_owner_id_request_id_key` — `UNIQUE (tenant_id, workspace_id, owner_id, request_id)`

Additional indexes

- `integrations.runs_owner` — `CREATE INDEX runs_owner ON integrations.runs USING btree (tenant_id, workspace_id, owner_id, created_at DESC)`

Policies

- `caller_scope` ALL for axios_runtime using `integrations.own(tenant_id, workspace_id, owner_id)` with check `integrations.own(tenant_id, workspace_id, owner_id)`

## issues.activity

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | no | — | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `issue_id` | `uuid` | no | — | — |
| `actor_id` | `uuid` | no | — | — |
| `kind` | `text` | no | — | — |
| `previous_status` | `text` | yes | — | — |
| `current_status` | `text` | yes | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `previous_priority` | `text` | yes | — | — |
| `current_priority` | `text` | yes | — | — |
| `previous_assignee` | `uuid` | yes | — | — |
| `current_assignee` | `uuid` | yes | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `activity_actor_id_fkey` — `FOREIGN KEY (actor_id) REFERENCES identity.principals(id)`
- `activity_current_assignee_fkey` — `FOREIGN KEY (current_assignee) REFERENCES identity.principals(id)`
- `activity_previous_assignee_fkey` — `FOREIGN KEY (previous_assignee) REFERENCES identity.principals(id)`
- `activity_tenant_id_workspace_id_issue_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, issue_id) REFERENCES issues.tickets(tenant_id, workspace_id, id)`
- `activity_pkey` — `PRIMARY KEY (id)`

Additional indexes

- `issues.issue_timeline` — `CREATE INDEX issue_timeline ON issues.activity USING btree (issue_id, id DESC)`

Policies

- `activity_read` SELECT for axios_runtime using `(EXISTS ( SELECT    FROM issues.tickets t   WHERE (t.id = activity.issue_id)))`

## issues.comments

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `issue_id` | `uuid` | no | — | — |
| `author` | `uuid` | no | `identity.actor()` | — |
| `request_key` | `uuid` | no | — | — |
| `body` | `text` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `comments_body_check` — `CHECK (((length(body) >= 1) AND (length(body) <= 4000)))`
- `comments_author_fkey` — `FOREIGN KEY (author) REFERENCES identity.principals(id)`
- `comments_tenant_id_workspace_id_issue_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, issue_id) REFERENCES issues.tickets(tenant_id, workspace_id, id)`
- `comments_pkey` — `PRIMARY KEY (id)`
- `comments_issue_id_author_request_key_key` — `UNIQUE (issue_id, author, request_key)`

Additional indexes

- `issues.issue_comments` — `CREATE INDEX issue_comments ON issues.comments USING btree (issue_id, created_at, id)`

Policies

- `comment_read` SELECT for axios_runtime using `(EXISTS ( SELECT    FROM issues.tickets t   WHERE (t.id = comments.issue_id)))`
- `comment_write` INSERT for axios_runtime with check `((author = identity.actor()) AND access.allowed('documents.upload'::text) AND (EXISTS ( SELECT    FROM issues.tickets t   WHERE (t.id = comments.issue_id))))`

## issues.tickets

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `reporter` | `uuid` | no | `identity.actor()` | — |
| `assignee` | `uuid` | yes | — | `{axios_runtime=w/postgres}` |
| `request_key` | `uuid` | no | — | — |
| `title` | `text` | no | — | — |
| `details` | `text` | no | — | — |
| `priority` | `text` | no | — | `{axios_runtime=w/postgres}` |
| `status` | `text` | no | `'open'::text` | `{axios_runtime=w/postgres}` |
| `revision` | `integer` | no | `0` | `{axios_runtime=w/postgres}` |
| `private` | `boolean` | no | `false` | — |
| `asset_id` | `uuid` | yes | — | — |
| `attachment_id` | `uuid` | yes | — | — |
| `compliance_id` | `uuid` | yes | — | — |
| `maintenance_id` | `uuid` | yes | — | — |
| `message_id` | `uuid` | yes | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `updated_at` | `timestamp with time zone` | no | `now()` | `{axios_runtime=w/postgres}` |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `tickets_check` — `CHECK (((message_id IS NULL) OR private))`
- `tickets_check1` — `CHECK (((NOT private) OR (assignee IS NULL) OR (assignee = reporter)))`
- `tickets_details_check` — `CHECK ((length(details) <= 6000))`
- `tickets_priority_check` — `CHECK ((priority = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'critical'::text])))`
- `tickets_revision_check` — `CHECK ((revision >= 0))`
- `tickets_status_check` — `CHECK ((status = ANY (ARRAY['open'::text, 'in_progress'::text, 'resolved'::text, 'closed'::text])))`
- `tickets_title_check` — `CHECK (((length(title) >= 1) AND (length(title) <= 160)))`
- `tickets_assignee_fkey` — `FOREIGN KEY (assignee) REFERENCES identity.principals(id)`
- `tickets_maintenance_id_fkey` — `FOREIGN KEY (maintenance_id) REFERENCES maintenance.assessments(id)`
- `tickets_message_id_fkey` — `FOREIGN KEY (message_id) REFERENCES knowledge.messages(id) ON DELETE SET NULL`
- `tickets_reporter_fkey` — `FOREIGN KEY (reporter) REFERENCES identity.principals(id)`
- `tickets_tenant_id_workspace_id_asset_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, asset_id) REFERENCES assets.registry(tenant_id, workspace_id, id)`
- `tickets_tenant_id_workspace_id_attachment_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, attachment_id) REFERENCES knowledge.versions(tenant_id, workspace_id, id)`
- `tickets_tenant_id_workspace_id_compliance_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, compliance_id) REFERENCES compliance.assessments(tenant_id, workspace_id, id) ON DELETE SET NULL (compliance_id)`
- `tickets_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `tickets_pkey` — `PRIMARY KEY (id)`
- `tickets_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`
- `tickets_tenant_id_workspace_id_reporter_request_key_key` — `UNIQUE (tenant_id, workspace_id, reporter, request_key)`

Additional indexes

- `issues.ticket_scope` — `CREATE INDEX ticket_scope ON issues.tickets USING btree (tenant_id, workspace_id, updated_at DESC, id)`

Policies

- `issue_insert` INSERT for axios_runtime with check `(knowledge.in_scope(tenant_id, workspace_id) AND (reporter = identity.actor()) AND access.allowed('documents.upload'::text) AND issues.visible_links(asset_id, attachment_id, compliance_id, maintenance_id, message_id))`
- `issue_read` SELECT for axios_runtime using `(knowledge.in_scope(tenant_id, workspace_id) AND ((NOT private) OR (reporter = identity.actor())) AND issues.visible_links(asset_id, attachment_id, compliance_id, maintenance_id, message_id))`
- `issue_update` UPDATE for axios_runtime using `(knowledge.in_scope(tenant_id, workspace_id) AND ((NOT private) OR (reporter = identity.actor())) AND access.allowed('documents.upload'::text) AND ((reporter = identity.actor()) OR (assignee = identity.actor()) OR access.allowed('organization.manage'::text)) AND issues.visible_links(asset_id, attachment_id, compliance_id, maintenance_id, message_id))`

## knowledge.artifacts

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `version_id` | `uuid` | no | — | — |
| `kind` | `text` | no | — | — |
| `profile` | `text` | no | — | — |
| `chunk_id` | `uuid` | yes | — | — |
| `media_type` | `text` | no | — | — |
| `bytes` | `bigint` | no | — | — |
| `sha256` | `text` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `structure` | `jsonb` | yes | — | — |
| `generation` | `uuid` | yes | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `artifact_structure_anchor` — `CHECK (((structure IS NULL) OR ((generation IS NOT NULL) AND (chunk_id IS NOT NULL))))`
- `artifacts_bytes_check` — `CHECK ((bytes >= 0))`
- `artifacts_sha256_check` — `CHECK ((sha256 ~ '^[0-9a-f]{64}$'::text))`
- `artifact_generation_anchor` — `FOREIGN KEY (version_id, generation, chunk_id) REFERENCES knowledge.chunks(version_id, generation, id) ON DELETE CASCADE`
- `artifacts_tenant_id_workspace_id_version_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, version_id) REFERENCES knowledge.versions(tenant_id, workspace_id, id)`
- `artifacts_version_id_chunk_id_fkey` — `FOREIGN KEY (version_id, chunk_id) REFERENCES knowledge.chunks(version_id, id) ON DELETE CASCADE`
- `artifacts_pkey` — `PRIMARY KEY (id)`

Additional indexes

- `knowledge.artifact_version_generation` — `CREATE INDEX artifact_version_generation ON knowledge.artifacts USING btree (version_id, generation)`

Policies

- `artifact_read` SELECT for axios_runtime using `knowledge.visible_version(version_id)`

## knowledge.chunks

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `version_id` | `uuid` | no | — | — |
| `ordinal` | `integer` | no | — | — |
| `page` | `integer` | no | — | — |
| `start_offset` | `integer` | no | — | — |
| `content` | `text` | no | — | — |
| `section` | `text` | no | — | — |
| `identifiers` | `text[]` | no | — | — |
| `model_id` | `text` | no | — | — |
| `embedding` | `real[]` | no | — | — |
| `search_vector` | `tsvector` | yes | `generated to_tsvector('simple'::regconfig, content)` | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `extraction_profile` | `text` | no | `'utf8-formfeed-1600-v1'::text` | — |
| `content_sha256` | `text` | yes | `generated knowledge.utf8_sha(content)` | — |
| `generation` | `uuid` | no | `COALESCE((NULLIF(current_setting('axios.index_generation'::text, true), ''::text))::uuid, '00000000-0000-0000-0000-000000000000'::uuid)` | — |
| `source_ref` | `integer` | yes | — | — |
| `parent_chunk_id` | `uuid` | yes | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `chunks_embedding_check` — `CHECK (((array_ndims(embedding) = 1) AND (cardinality(embedding) = 384) AND (array_position(embedding, NULL::real) IS NULL)))`
- `chunks_ordinal_check` — `CHECK ((ordinal >= 0))`
- `chunks_page_check` — `CHECK ((page > 0))`
- `chunks_start_offset_check` — `CHECK ((start_offset >= 0))`
- `chunks_model_id_fkey` — `FOREIGN KEY (model_id) REFERENCES knowledge.models(id)`
- `chunks_tenant_id_workspace_id_version_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, version_id) REFERENCES knowledge.versions(tenant_id, workspace_id, id)`
- `chunks_version_id_generation_parent_chunk_id_fkey` — `FOREIGN KEY (version_id, generation, parent_chunk_id) REFERENCES knowledge.chunks(version_id, generation, id) DEFERRABLE INITIALLY DEFERRED`
- `chunks_pkey` — `PRIMARY KEY (id)`
- `chunk_generation_identity` — `UNIQUE (version_id, generation, id)`
- `chunk_generation_ordinal` — `UNIQUE (version_id, generation, ordinal)`
- `chunks_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`
- `chunks_version_id_id_key` — `UNIQUE (version_id, id)`

Additional indexes

- `knowledge.chunk_reuse` — `CREATE INDEX chunk_reuse ON knowledge.chunks USING btree (tenant_id, workspace_id, model_id, content_sha256)`
- `knowledge.chunk_tags` — `CREATE INDEX chunk_tags ON knowledge.chunks USING gin (identifiers)`
- `knowledge.chunk_terms` — `CREATE INDEX chunk_terms ON knowledge.chunks USING gin (search_vector)`
- `knowledge.chunk_version` — `CREATE INDEX chunk_version ON knowledge.chunks USING btree (tenant_id, workspace_id, version_id)`

Policies

- `chunk_read` SELECT for axios_runtime using `((tenant_id = ( SELECT tenancy.selected() AS selected)) AND (workspace_id = ( SELECT knowledge.space() AS space)) AND (version_id IN ( SELECT v.id    FROM knowledge.versions v   WHERE ((v.tenant_id = ( SELECT tenancy.selected() AS selected)) AND (v.workspace_id = ( SELECT knowledge.space() AS space))))))`

## knowledge.citations

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `message_id` | `uuid` | no | — | — |
| `ordinal` | `integer` | no | — | — |
| `chunk_id` | `uuid` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `citations_tenant_id_workspace_id_chunk_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, chunk_id) REFERENCES knowledge.chunks(tenant_id, workspace_id, id)`
- `citations_tenant_id_workspace_id_message_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, message_id) REFERENCES knowledge.messages(tenant_id, workspace_id, id)`
- `citations_pkey` — `PRIMARY KEY (message_id, ordinal)`

Additional indexes

- `knowledge.citations_evidence` — `CREATE INDEX citations_evidence ON knowledge.citations USING btree (chunk_id)`

Policies

- `cite_create` INSERT for axios_runtime with check `((EXISTS ( SELECT    FROM knowledge.messages m   WHERE (m.id = citations.message_id))) AND knowledge.visible_chunk(chunk_id))`
- `cite_read` SELECT for axios_runtime using `((EXISTS ( SELECT    FROM knowledge.messages m   WHERE (m.id = citations.message_id))) AND knowledge.visible_chunk(chunk_id))`

## knowledge.collections

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | `{axios_runtime=a/postgres}` |
| `workspace_id` | `uuid` | no | — | `{axios_runtime=a/postgres}` |
| `creator` | `uuid` | no | — | `{axios_runtime=a/postgres}` |
| `name` | `text` | no | — | `{axios_runtime=a/postgres}` |
| `description` | `text` | no | `''::text` | `{axios_runtime=a/postgres}` |
| `visibility` | `text` | no | `'private'::text` | `{axios_runtime=a/postgres}` |
| `archived` | `boolean` | no | `false` | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `updated_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `collections_name_check` — `CHECK (((length(name) >= 1) AND (length(name) <= 240)))`
- `collections_visibility_check` — `CHECK ((visibility = ANY (ARRAY['private'::text, 'workspace'::text])))`
- `collections_creator_fkey` — `FOREIGN KEY (creator) REFERENCES identity.principals(id)`
- `collections_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `collections_pkey` — `PRIMARY KEY (id)`
- `collections_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`

Policies

- `collection_create` INSERT for axios_runtime with check `(knowledge.in_scope(tenant_id, workspace_id) AND (creator = identity.actor()) AND access.allowed('documents.upload'::text) AND ((visibility = 'private'::text) OR knowledge.can_publish(tenant_id)))`
- `collection_read` SELECT for axios_runtime using `(((creator = identity.actor()) AND (NOT archived) AND knowledge.in_scope(tenant_id, workspace_id)) OR knowledge.collection_access(id))`

## knowledge.conversations

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | `{axios_runtime=a/postgres}` |
| `workspace_id` | `uuid` | no | — | `{axios_runtime=a/postgres}` |
| `owner_id` | `uuid` | no | — | `{axios_runtime=a/postgres}` |
| `title` | `text` | no | — | `{axios_runtime=aw/postgres}` |
| `archived` | `boolean` | no | `false` | `{axios_runtime=w/postgres}` |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `updated_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `conversations_owner_id_fkey` — `FOREIGN KEY (owner_id) REFERENCES identity.principals(id)`
- `conversations_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `conversations_pkey` — `PRIMARY KEY (id)`
- `conversations_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`

Additional indexes

- `knowledge.conversation_recent` — `CREATE INDEX conversation_recent ON knowledge.conversations USING btree (tenant_id, workspace_id, owner_id, updated_at DESC, id) WHERE (NOT archived)`

Policies

- `chat_create` INSERT for axios_runtime with check `((owner_id = identity.actor()) AND knowledge.in_scope(tenant_id, workspace_id))`
- `chat_read` SELECT for axios_runtime using `((owner_id = ( SELECT identity.actor() AS actor)) AND (NOT archived) AND (tenant_id = ( SELECT tenancy.selected() AS selected)) AND (workspace_id = ( SELECT knowledge.space() AS space)) AND ( SELECT knowledge.in_scope(tenancy.selected(), knowledge.space()) AS in_scope))`
- `chat_update` UPDATE for axios_runtime using `knowledge.own_chat(id)` with check `((owner_id = identity.actor()) AND knowledge.in_scope(tenant_id, workspace_id))`

## knowledge.documents

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `collection_id` | `uuid` | yes | — | — |
| `creator` | `uuid` | no | — | — |
| `title` | `text` | no | — | — |
| `visibility` | `text` | no | `'private'::text` | — |
| `active_version` | `uuid` | yes | — | — |
| `lifecycle` | `text` | no | `'active'::text` | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `updated_at` | `timestamp with time zone` | no | `now()` | — |
| `active_generation` | `uuid` | no | `'00000000-0000-0000-0000-000000000000'::uuid` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `documents_check` — `CHECK (((visibility <> 'collection'::text) OR (collection_id IS NOT NULL)))`
- `documents_lifecycle_check` — `CHECK ((lifecycle = ANY (ARRAY['active'::text, 'archived'::text, 'deleted'::text])))`
- `documents_title_check` — `CHECK (((length(title) >= 1) AND (length(title) <= 240)))`
- `documents_visibility_check` — `CHECK ((visibility = ANY (ARRAY['private'::text, 'workspace'::text, 'collection'::text])))`
- `documents_active_version_active_generation_fkey` — `FOREIGN KEY (active_version, active_generation) REFERENCES knowledge.versions(id, active_generation) ON UPDATE CASCADE`
- `documents_creator_fkey` — `FOREIGN KEY (creator) REFERENCES identity.principals(id)`
- `documents_tenant_id_workspace_id_collection_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, collection_id) REFERENCES knowledge.collections(tenant_id, workspace_id, id)`
- `documents_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `documents_tenant_id_workspace_id_id_active_version_fkey` — `FOREIGN KEY (tenant_id, workspace_id, id, active_version) REFERENCES knowledge.versions(tenant_id, workspace_id, document_id, id)`
- `documents_pkey` — `PRIMARY KEY (id)`
- `documents_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`

Additional indexes

- `knowledge.documents_list` — `CREATE INDEX documents_list ON knowledge.documents USING btree (tenant_id, workspace_id, created_at DESC, id) WHERE (lifecycle = 'active'::text)`

Policies

- `doc_read` SELECT for axios_runtime using `knowledge.doc_access(id)`

## knowledge.edges

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `evidence` | `uuid` | no | — | — |
| `source_id` | `uuid` | no | — | — |
| `target_id` | `uuid` | no | — | — |
| `kind` | `text` | no | — | — |
| `confirmed` | `boolean` | no | `false` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `edges_tenant_id_workspace_id_evidence_fkey` — `FOREIGN KEY (tenant_id, workspace_id, evidence) REFERENCES knowledge.chunks(tenant_id, workspace_id, id)`
- `edges_tenant_id_workspace_id_source_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, source_id) REFERENCES knowledge.entities(tenant_id, workspace_id, id)`
- `edges_tenant_id_workspace_id_target_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, target_id) REFERENCES knowledge.entities(tenant_id, workspace_id, id)`
- `edges_pkey` — `PRIMARY KEY (id)`
- `edges_source_id_target_id_evidence_kind_key` — `UNIQUE (source_id, target_id, evidence, kind)`

Policies

- `edge_read` SELECT for axios_runtime using `(knowledge.live_chunk(evidence) AND (EXISTS ( SELECT    FROM knowledge.entities   WHERE (entities.id = edges.source_id))) AND (EXISTS ( SELECT    FROM knowledge.entities   WHERE (entities.id = edges.target_id))))`

## knowledge.entities

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `evidence` | `uuid` | no | — | — |
| `kind` | `text` | no | — | — |
| `name` | `text` | no | — | — |
| `confirmed` | `boolean` | no | `false` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `entities_tenant_id_workspace_id_evidence_fkey` — `FOREIGN KEY (tenant_id, workspace_id, evidence) REFERENCES knowledge.chunks(tenant_id, workspace_id, id)`
- `entities_pkey` — `PRIMARY KEY (id)`
- `entities_evidence_kind_name_key` — `UNIQUE (evidence, kind, name)`
- `entities_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`

Policies

- `entity_read` SELECT for axios_runtime using `knowledge.live_chunk(evidence)`

## knowledge.external_resources

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `source_id` | `uuid` | no | — | — |
| `external_key` | `text` | no | — | — |
| `document_id` | `uuid` | no | — | — |
| `revision` | `text` | no | — | `{axios_runtime=w/postgres}` |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `external_resources_tenant_id_workspace_id_document_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, document_id) REFERENCES knowledge.documents(tenant_id, workspace_id, id)`
- `external_resources_tenant_id_workspace_id_source_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, source_id) REFERENCES knowledge.sources(tenant_id, workspace_id, id)`
- `external_resources_pkey` — `PRIMARY KEY (source_id, external_key)`

Additional indexes

- `knowledge.connector_document_lookup` — `CREATE INDEX connector_document_lookup ON knowledge.external_resources USING btree (document_id)`

Policies

- `connector_mapping_insert` INSERT for axios_runtime with check `(knowledge.doc_access(document_id, true) AND access.allowed('organization.manage'::text) AND (EXISTS ( SELECT    FROM knowledge.sources s   WHERE (s.id = external_resources.source_id))))`
- `connector_mapping_update` UPDATE for axios_runtime using `(knowledge.doc_access(document_id, true) AND access.allowed('organization.manage'::text) AND (EXISTS ( SELECT    FROM knowledge.sources s   WHERE (s.id = external_resources.source_id))))` with check `(knowledge.doc_access(document_id, true) AND access.allowed('organization.manage'::text) AND (EXISTS ( SELECT    FROM knowledge.sources s   WHERE (s.id = external_resources.source_id))))`
- `mapping_read` SELECT for axios_runtime using `(knowledge.doc_access(document_id) AND (EXISTS ( SELECT    FROM knowledge.sources s   WHERE (s.id = external_resources.source_id))))`

## knowledge.grants

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `document_id` | `uuid` | yes | — | — |
| `collection_id` | `uuid` | yes | — | — |
| `principal_id` | `uuid` | yes | — | — |
| `org_role` | `text` | yes | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `grants_check` — `CHECK ((num_nonnulls(document_id, collection_id) = 1))`
- `grants_check1` — `CHECK ((num_nonnulls(principal_id, org_role) = 1))`
- `grants_org_role_fkey` — `FOREIGN KEY (org_role) REFERENCES access.roles(role)`
- `grants_principal_id_fkey` — `FOREIGN KEY (principal_id) REFERENCES identity.principals(id)`
- `grants_tenant_id_workspace_id_collection_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, collection_id) REFERENCES knowledge.collections(tenant_id, workspace_id, id)`
- `grants_tenant_id_workspace_id_document_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, document_id) REFERENCES knowledge.documents(tenant_id, workspace_id, id)`
- `grants_pkey` — `PRIMARY KEY (id)`
- `grants_document_id_collection_id_principal_id_org_role_key` — `UNIQUE NULLS NOT DISTINCT (document_id, collection_id, principal_id, org_role)`

Policies

- `grant_read` SELECT for axios_runtime using `(knowledge.doc_access(document_id, true) OR knowledge.collection_access(collection_id, true))`

## knowledge.jobs

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `version_id` | `uuid` | no | — | — |
| `operation` | `text` | no | — | — |
| `state` | `text` | no | `'pending'::text` | — |
| `attempts` | `integer` | no | `0` | — |
| `available_at` | `timestamp with time zone` | no | `now()` | — |
| `lease` | `uuid` | yes | — | — |
| `lease_until` | `timestamp with time zone` | yes | — | — |
| `error_code` | `text` | yes | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `updated_at` | `timestamp with time zone` | no | `now()` | — |
| `stage` | `text` | no | `'queued'::text` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `job_fence_state` — `CHECK (((attempts >= 0) AND (((state = 'running'::text) AND (lease IS NOT NULL) AND (lease_until IS NOT NULL)) OR ((state <> 'running'::text) AND (lease IS NULL)))))`
- `jobs_operation_check` — `CHECK ((operation = ANY (ARRAY['index'::text, 'purge'::text])))`
- `jobs_state_check` — `CHECK ((state = ANY (ARRAY['pending'::text, 'running'::text, 'succeeded'::text, 'failed'::text, 'cancelled'::text])))`
- `jobs_tenant_id_workspace_id_version_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, version_id) REFERENCES knowledge.versions(tenant_id, workspace_id, id)`
- `jobs_pkey` — `PRIMARY KEY (id)`
- `jobs_version_id_operation_key` — `UNIQUE (version_id, operation)`

Additional indexes

- `knowledge.jobs_poll` — `CREATE INDEX jobs_poll ON knowledge.jobs USING btree (available_at, created_at) WHERE (state = ANY (ARRAY['pending'::text, 'running'::text]))`
- `knowledge.jobs_tenant_backlog` — `CREATE INDEX jobs_tenant_backlog ON knowledge.jobs USING btree (tenant_id) WHERE ((operation = 'index'::text) AND (state = ANY (ARRAY['pending'::text, 'running'::text])))`

Policies

- `job_read` SELECT for axios_runtime using `knowledge.visible_version(version_id)`

## knowledge.live_passages

View · RLS off.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | yes | — | — |
| `tenant_id` | `uuid` | yes | — | — |
| `workspace_id` | `uuid` | yes | — | — |
| `version_id` | `uuid` | yes | — | — |
| `generation` | `uuid` | yes | — | — |
| `ordinal` | `integer` | yes | — | — |
| `page` | `integer` | yes | — | — |
| `section` | `text` | yes | — | — |
| `start_offset` | `integer` | yes | — | — |
| `content` | `text` | yes | — | — |
| `identifiers` | `text[]` | yes | — | — |
| `model_id` | `text` | yes | — | — |
| `embedding` | `real[]` | yes | — | — |
| `search_vector` | `tsvector` | yes | — | — |
| `parent_chunk_id` | `uuid` | yes | — | — |
| `source_ref` | `integer` | yes | — | — |
| `document_id` | `uuid` | yes | — | — |
| `document_name` | `text` | yes | — | — |
| `collection_id` | `uuid` | yes | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

View options `security_invoker=true`.

```sql
 SELECT c.id,
    c.tenant_id,
    c.workspace_id,
    c.version_id,
    c.generation,
    c.ordinal,
    c.page,
    c.section,
    c.start_offset,
    c.content,
    c.identifiers,
    c.model_id,
    c.embedding,
    c.search_vector,
    c.parent_chunk_id,
    c.source_ref,
    d.id AS document_id,
    d.title AS document_name,
    d.collection_id
   FROM knowledge.documents d
     JOIN knowledge.chunks c ON c.tenant_id = d.tenant_id AND c.workspace_id = d.workspace_id AND c.version_id = d.active_version AND c.generation = d.active_generation
  WHERE d.lifecycle = 'active'::text AND d.tenant_id = (( SELECT tenancy.selected() AS selected)) AND d.workspace_id = (( SELECT knowledge.space() AS space));
```

## knowledge.messages

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | `{axios_runtime=a/postgres}` |
| `workspace_id` | `uuid` | no | — | `{axios_runtime=a/postgres}` |
| `conversation_id` | `uuid` | no | — | `{axios_runtime=a/postgres}` |
| `ordinal` | `integer` | no | — | `{axios_runtime=a/postgres}` |
| `request_key` | `uuid` | no | — | `{axios_runtime=a/postgres}` |
| `role` | `text` | no | — | `{axios_runtime=a/postgres}` |
| `content` | `text` | no | — | `{axios_runtime=aw/postgres}` |
| `state` | `text` | no | — | `{axios_runtime=aw/postgres}` |
| `model` | `text` | yes | — | `{axios_runtime=aw/postgres}` |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `messages_ordinal_check` — `CHECK ((ordinal > 0))`
- `messages_role_check` — `CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text])))`
- `messages_state_check` — `CHECK ((state = ANY (ARRAY['complete'::text, 'pending'::text, 'failed'::text])))`
- `messages_tenant_id_workspace_id_conversation_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, conversation_id) REFERENCES knowledge.conversations(tenant_id, workspace_id, id)`
- `messages_pkey` — `PRIMARY KEY (id)`
- `messages_conversation_id_ordinal_key` — `UNIQUE (conversation_id, ordinal)`
- `messages_conversation_id_request_key_role_key` — `UNIQUE (conversation_id, request_key, role)`
- `messages_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`

Policies

- `message_create` INSERT for axios_runtime with check `knowledge.own_chat(conversation_id)`
- `message_read` SELECT for axios_runtime using `knowledge.message_safe(id)`
- `message_update` UPDATE for axios_runtime using `knowledge.own_chat(conversation_id)` with check `knowledge.own_chat(conversation_id)`

## knowledge.models

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `text` | no | — | — |
| `dimensions` | `integer` | no | — | — |
| `metric` | `text` | no | — | — |
| `provider` | `text` | no | — | — |
| `preprocessing` | `text` | no | — | — |
| `lifecycle` | `text` | no | `'active'::text` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `models_dimensions_check` — `CHECK ((dimensions = 384))`
- `models_lifecycle_check` — `CHECK ((lifecycle = ANY (ARRAY['active'::text, 'retired'::text])))`
- `models_metric_check` — `CHECK ((metric = 'cosine'::text))`
- `models_pkey` — `PRIMARY KEY (id)`

Policies

- `models_read` SELECT for axios_runtime using `true`

## knowledge.pages

View · RLS off.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | yes | — | — |
| `workspace_id` | `uuid` | yes | — | — |
| `version_id` | `uuid` | yes | — | — |
| `page` | `integer` | yes | — | — |
| `start_offset` | `integer` | yes | — | — |
| `end_offset` | `integer` | yes | — | — |
| `chunk_count` | `bigint` | yes | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

View options `security_invoker=true`.

```sql
 SELECT c.tenant_id,
    c.workspace_id,
    c.version_id,
    c.page,
    min(c.start_offset) AS start_offset,
    max(c.start_offset + length(c.content)) AS end_offset,
    count(*) AS chunk_count
   FROM knowledge.chunks c
     JOIN knowledge.versions v ON v.id = c.version_id AND v.active_generation = c.generation
  GROUP BY c.tenant_id, c.workspace_id, c.version_id, c.page;
```

## knowledge.sources

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `owner_id` | `uuid` | no | — | — |
| `connector` | `text` | no | — | — |
| `external_id` | `text` | no | — | — |
| `configuration_ref` | `uuid` | yes | — | — |
| `credential_ref` | `uuid` | yes | — | — |
| `state` | `text` | no | `'disconnected'::text` | `{axios_runtime=w/postgres}` |
| `checkpoint` | `text` | yes | — | `{axios_runtime=w/postgres}` |
| `last_success` | `timestamp with time zone` | yes | — | `{axios_runtime=w/postgres}` |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `updated_at` | `timestamp with time zone` | no | `now()` | `{axios_runtime=w/postgres}` |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `sources_state_check` — `CHECK ((state = ANY (ARRAY['disconnected'::text, 'ready'::text, 'syncing'::text, 'failed'::text])))`
- `sources_owner_id_fkey` — `FOREIGN KEY (owner_id) REFERENCES identity.principals(id)`
- `sources_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `sources_pkey` — `PRIMARY KEY (id)`
- `sources_tenant_id_workspace_id_connector_external_id_key` — `UNIQUE (tenant_id, workspace_id, connector, external_id)`
- `sources_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`

Policies

- `connector_source_insert` INSERT for axios_runtime with check `(integrations.own(tenant_id, workspace_id, owner_id) AND access.allowed('organization.manage'::text) AND (connector = ANY (ARRAY['github'::text, 'google-drive'::text])))`
- `connector_source_update` UPDATE for axios_runtime using `(integrations.own(tenant_id, workspace_id, owner_id) AND access.allowed('organization.manage'::text))` with check `(integrations.own(tenant_id, workspace_id, owner_id) AND access.allowed('organization.manage'::text))`
- `source_read` SELECT for axios_runtime using `(knowledge.in_scope(tenant_id, workspace_id) AND (owner_id = identity.actor()))`

## knowledge.versions

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `document_id` | `uuid` | no | — | — |
| `ordinal` | `integer` | no | — | — |
| `creator` | `uuid` | no | — | — |
| `filename` | `text` | no | — | — |
| `media_type` | `text` | no | — | — |
| `bytes` | `integer` | no | — | — |
| `sha256` | `text` | no | — | — |
| `backend` | `text` | no | — | — |
| `bucket` | `text` | no | — | — |
| `request_key` | `uuid` | no | — | — |
| `state` | `text` | no | `'uploading'::text` | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `expires_at` | `timestamp with time zone` | no | `(now() + '00:30:00'::interval)` | — |
| `registration` | `jsonb` | yes | — | — |
| `active_generation` | `uuid` | no | `'00000000-0000-0000-0000-000000000000'::uuid` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `versions_backend_check` — `CHECK ((backend = ANY (ARRAY['local'::text, 's3'::text])))`
- `versions_bytes_check` — `CHECK (((bytes >= 1) AND (bytes <= 8388608)))`
- `versions_ordinal_check` — `CHECK ((ordinal > 0))`
- `versions_sha256_check` — `CHECK ((sha256 ~ '^[0-9a-f]{64}$'::text))`
- `versions_state_check` — `CHECK ((state = ANY (ARRAY['uploading'::text, 'stored'::text, 'processing'::text, 'indexed'::text, 'failed'::text, 'purged'::text])))`
- `versions_creator_fkey` — `FOREIGN KEY (creator) REFERENCES identity.principals(id)`
- `versions_tenant_id_workspace_id_document_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, document_id) REFERENCES knowledge.documents(tenant_id, workspace_id, id)`
- `versions_pkey` — `PRIMARY KEY (id)`
- `versions_document_id_ordinal_key` — `UNIQUE (document_id, ordinal)`
- `versions_id_active_generation_key` — `UNIQUE (id, active_generation)`
- `versions_tenant_id_workspace_id_creator_request_key_key` — `UNIQUE (tenant_id, workspace_id, creator, request_key)`
- `versions_tenant_id_workspace_id_document_id_id_key` — `UNIQUE (tenant_id, workspace_id, document_id, id)`
- `versions_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`

Additional indexes

- `knowledge.expired_uploads` — `CREATE INDEX expired_uploads ON knowledge.versions USING btree (expires_at) WHERE (state = 'uploading'::text)`
- `knowledge.extraction_reuse` — `CREATE INDEX extraction_reuse ON knowledge.versions USING btree (tenant_id, workspace_id, sha256)`
- `knowledge.version_lookup` — `CREATE INDEX version_lookup ON knowledge.versions USING btree (tenant_id, workspace_id, document_id, ordinal DESC)`

Policies

- `version_read` SELECT for axios_runtime using `((state <> 'purged'::text) AND (tenant_id = ( SELECT tenancy.selected() AS selected)) AND (workspace_id = ( SELECT knowledge.space() AS space)) AND (document_id IN ( SELECT d.id    FROM knowledge.documents d   WHERE ((d.tenant_id = ( SELECT tenancy.selected() AS selected)) AND (d.workspace_id = ( SELECT knowledge.space() AS space))))))`

## maintenance.assessments

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `channel_id` | `uuid` | no | — | — |
| `request_id` | `uuid` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |
| `model_version` | `text` | no | — | — |
| `origin` | `text` | no | — | — |
| `first_observation` | `uuid` | no | — | — |
| `last_observation` | `uuid` | no | — | — |
| `sample_count` | `integer` | no | — | — |
| `assessment` | `text` | no | — | — |
| `median` | `double precision` | no | — | — |
| `mad` | `double precision` | no | — | — |
| `score` | `double precision` | yes | — | — |
| `change` | `double precision` | no | — | — |
| `observation_ids` | `uuid[]` | yes | — | — |
| `trend_per_hour` | `double precision` | yes | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `assessment_window` — `CHECK (((observation_ids IS NULL) OR ((cardinality(observation_ids) = sample_count) AND (array_position(observation_ids, NULL::uuid) IS NULL) AND (observation_ids[1] = first_observation) AND (observation_ids[sample_count] = last_observation))))`
- `assessments_assessment_check` — `CHECK ((assessment = ANY (ARRAY['anomaly'::text, 'within_baseline'::text, 'flat_baseline'::text])))`
- `assessments_mad_check` — `CHECK ((mad >= (0)::double precision))`
- `assessments_origin_check` — `CHECK ((origin = ANY (ARRAY['simulated'::text, 'historical'::text, 'live'::text])))`
- `assessments_sample_count_check` — `CHECK (((sample_count >= 13) AND (sample_count <= 121)))`
- `assessments_score_check` — `CHECK (((score IS NULL) OR ((score >= (0)::double precision) AND (score <= ('1000000000000'::numeric)::double precision))))`
- `assessments_tenant_id_workspace_id_channel_id_first_observ_fkey` — `FOREIGN KEY (tenant_id, workspace_id, channel_id, first_observation) REFERENCES telemetry.observations(tenant_id, workspace_id, channel_id, id)`
- `assessments_tenant_id_workspace_id_channel_id_last_observa_fkey` — `FOREIGN KEY (tenant_id, workspace_id, channel_id, last_observation) REFERENCES telemetry.observations(tenant_id, workspace_id, channel_id, id)`
- `assessments_pkey` — `PRIMARY KEY (id)`
- `assessments_tenant_id_workspace_id_request_id_key` — `UNIQUE (tenant_id, workspace_id, request_id)`

Additional indexes

- `maintenance.maintenance_assessments_channel` — `CREATE INDEX maintenance_assessments_channel ON maintenance.assessments USING btree (channel_id, created_at DESC, id)`

Policies

- `scoped_insert` INSERT for axios_runtime with check `(access.operations_scope('maintenance'::text, tenant_id, workspace_id, 'operations.write'::text) AND (EXISTS ( SELECT    FROM telemetry.channels c   WHERE (c.id = assessments.channel_id))))`
- `scoped_read` SELECT for axios_runtime using `(access.operations_scope('maintenance'::text, tenant_id, workspace_id, 'operations.read'::text) AND (EXISTS ( SELECT    FROM telemetry.channels c   WHERE (c.id = assessments.channel_id))))`

## maintenance.events

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `asset_id` | `uuid` | no | — | — |
| `request_id` | `uuid` | no | — | — |
| `occurred_at` | `timestamp with time zone` | no | — | — |
| `kind` | `text` | no | — | — |
| `note` | `text` | no | — | — |
| `chunk_id` | `uuid` | yes | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `events_kind_check` — `CHECK ((kind = ANY (ARRAY['inspection'::text, 'maintenance'::text, 'failure'::text])))`
- `events_note_check` — `CHECK (((char_length(note) >= 1) AND (char_length(note) <= 2400)))`
- `events_chunk_id_fkey` — `FOREIGN KEY (chunk_id) REFERENCES knowledge.chunks(id) ON DELETE CASCADE`
- `events_tenant_id_workspace_id_asset_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, asset_id) REFERENCES assets.registry(tenant_id, workspace_id, id)`
- `events_pkey` — `PRIMARY KEY (id)`
- `events_tenant_id_workspace_id_request_id_key` — `UNIQUE (tenant_id, workspace_id, request_id)`

Additional indexes

- `maintenance.maintenance_source` — `CREATE INDEX maintenance_source ON maintenance.events USING btree (chunk_id)`
- `maintenance.maintenance_timeline` — `CREATE INDEX maintenance_timeline ON maintenance.events USING btree (asset_id, occurred_at DESC, id)`

Policies

- `scoped_insert` INSERT for axios_runtime with check `(access.operations_scope('maintenance'::text, tenant_id, workspace_id, 'operations.write'::text) AND (EXISTS ( SELECT    FROM assets.registry a   WHERE (a.id = events.asset_id))) AND ((chunk_id IS NULL) OR knowledge.live_chunk(chunk_id)))`
- `scoped_read` SELECT for axios_runtime using `(access.operations_scope('maintenance'::text, tenant_id, workspace_id, 'operations.read'::text) AND (EXISTS ( SELECT    FROM assets.registry a   WHERE (a.id = events.asset_id))) AND ((chunk_id IS NULL) OR knowledge.live_chunk(chunk_id)))`

## notify.deliveries

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `inbox_id` | `uuid` | no | — | — |
| `state` | `text` | no | `'queued'::text` | — |
| `attempts` | `smallint` | no | `0` | — |
| `next_at` | `timestamp with time zone` | no | `now()` | — |
| `lease` | `uuid` | yes | — | — |
| `updated_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `deliveries_attempts_check` — `CHECK (((attempts >= 0) AND (attempts <= 5)))`
- `deliveries_state_check` — `CHECK ((state = ANY (ARRAY['queued'::text, 'sending'::text, 'sent'::text, 'failed'::text, 'cancelled'::text])))`
- `deliveries_inbox_id_fkey` — `FOREIGN KEY (inbox_id) REFERENCES notify.inbox(id) ON DELETE CASCADE`
- `deliveries_pkey` — `PRIMARY KEY (inbox_id)`

Additional indexes

- `notify.delivery_work` — `CREATE INDEX delivery_work ON notify.deliveries USING btree (next_at, inbox_id) WHERE (state = ANY (ARRAY['queued'::text, 'sending'::text]))`

Policies

- `delivery_read` SELECT for axios_runtime using `(EXISTS ( SELECT    FROM notify.inbox n   WHERE (n.id = deliveries.inbox_id)))`

## notify.inbox

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `recipient` | `uuid` | no | — | — |
| `kind` | `text` | no | — | — |
| `severity` | `text` | no | — | — |
| `subject_id` | `uuid` | no | — | — |
| `event_key` | `text` | no | — | — |
| `delivered_at` | `timestamp with time zone` | no | `now()` | — |
| `read_at` | `timestamp with time zone` | yes | — | `{axios_runtime=w/postgres}` |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `inbox_kind_check` — `CHECK ((kind = ANY (ARRAY['ingestion'::text, 'compliance'::text, 'maintenance'::text, 'approval'::text, 'integration'::text, 'membership'::text, 'assignment'::text, 'ticket_status'::text])))`
- `inbox_severity_check` — `CHECK ((severity = ANY (ARRAY['info'::text, 'warning'::text, 'high'::text])))`
- `inbox_recipient_fkey` — `FOREIGN KEY (recipient) REFERENCES identity.principals(id)`
- `inbox_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `inbox_pkey` — `PRIMARY KEY (id)`
- `inbox_tenant_id_workspace_id_recipient_event_key_key` — `UNIQUE (tenant_id, workspace_id, recipient, event_key)`

Additional indexes

- `notify.notify_owner` — `CREATE INDEX notify_owner ON notify.inbox USING btree (tenant_id, workspace_id, recipient, delivered_at DESC, id)`

Policies

- `inbox_visibility` ALL for axios_runtime using `((recipient = identity.actor()) AND knowledge.in_scope(tenant_id, workspace_id) AND CASE kind     WHEN 'ingestion'::text THEN knowledge.visible_version(subject_id)     WHEN 'compliance'::text THEN (EXISTS ( SELECT        FROM compliance.assessments a       WHERE (a.id = inbox.subject_id)))     WHEN 'maintenance'::text THEN (EXISTS ( SELECT        FROM maintenance.assessments a       WHERE (a.id = inbox.subject_id)))     WHEN 'approval'::text THEN (EXISTS ( SELECT        FROM integrations.runs r       WHERE (r.id = inbox.subject_id)))     WHEN 'integration'::text THEN (EXISTS ( SELECT        FROM knowledge.sources s       WHERE (s.id = inbox.subject_id)))     WHEN 'assignment'::text THEN (EXISTS ( SELECT        FROM issues.tickets t       WHERE ((t.id = inbox.subject_id) AND (t.assignee = identity.actor()))))     WHEN 'ticket_status'::text THEN (EXISTS ( SELECT        FROM issues.tickets t       WHERE ((t.id = inbox.subject_id) AND ((identity.actor() = t.assignee) OR (identity.actor() = t.reporter)))))     ELSE true END)`

## notify.preferences

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `recipient` | `uuid` | no | — | — |
| `muted` | `text[]` | no | `'{}'::text[]` | `{axios_runtime=w/postgres}` |
| `email_enabled` | `boolean` | no | `false` | `{axios_runtime=w/postgres}` |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `preferences_recipient_fkey` — `FOREIGN KEY (recipient) REFERENCES identity.principals(id)`
- `preferences_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `preferences_pkey` — `PRIMARY KEY (tenant_id, workspace_id, recipient)`

Policies

- `notify_preferences` ALL for axios_runtime using `((recipient = identity.actor()) AND knowledge.in_scope(tenant_id, workspace_id))`

## organizations.invitations

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `organization_id` | `uuid` | no | — | — |
| `email` | `text` | no | — | — |
| `role` | `text` | no | — | — |
| `token_hash` | `text` | no | — | — |
| `expires_at` | `timestamp with time zone` | no | — | — |
| `accepted_at` | `timestamp with time zone` | yes | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `invitations_role_check` — `CHECK ((role <> 'owner'::text))`
- `invitations_organization_id_fkey` — `FOREIGN KEY (organization_id) REFERENCES organizations.organizations(id)`
- `invitations_role_fkey` — `FOREIGN KEY (role) REFERENCES access.roles(role)`
- `invitations_pkey` — `PRIMARY KEY (id)`
- `invitations_token_hash_key` — `UNIQUE (token_hash)`

Additional indexes

- `organizations.invitations_by_org` — `CREATE INDEX invitations_by_org ON organizations.invitations USING btree (organization_id)`

## organizations.memberships

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `organization_id` | `uuid` | no | — | — |
| `principal_id` | `uuid` | no | — | — |
| `realm` | `text` | yes | `generated 'organizational'::text` | — |
| `role` | `text` | no | — | — |
| `active` | `boolean` | no | `true` | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `memberships_organization_id_fkey` — `FOREIGN KEY (organization_id) REFERENCES organizations.organizations(id)`
- `memberships_principal_id_realm_fkey` — `FOREIGN KEY (principal_id, realm) REFERENCES identity.principals(id, realm)`
- `memberships_role_fkey` — `FOREIGN KEY (role) REFERENCES access.roles(role)`
- `memberships_pkey` — `PRIMARY KEY (organization_id, principal_id)`

Additional indexes

- `organizations.memberships_by_principal` — `CREATE INDEX memberships_by_principal ON organizations.memberships USING btree (principal_id) WHERE active`
- `organizations.one_owner` — `CREATE UNIQUE INDEX one_owner ON organizations.memberships USING btree (organization_id) WHERE (role = 'owner'::text)`

Policies

- `member_directory` SELECT for axios_runtime using `(access.allowed('members.read'::text) AND (organization_id IN ( SELECT a.organization_id    FROM tenancy.available() a(tenant_id, organization_id, account_id, role, policy_version)   WHERE (a.tenant_id = tenancy.selected()))))`

## organizations.organization_settings

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `organization_id` | `uuid` | no | — | — |
| `preferences` | `jsonb` | no | `'{}'::jsonb` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `organization_settings_preferences_check` — `CHECK ((jsonb_typeof(preferences) = 'object'::text))`
- `organization_settings_organization_id_fkey` — `FOREIGN KEY (organization_id) REFERENCES organizations.organizations(id)`
- `organization_settings_pkey` — `PRIMARY KEY (organization_id)`

Policies

- `org_settings` SELECT for axios_runtime using `(access.allowed('organization.manage'::text) AND (organization_id IN ( SELECT a.organization_id    FROM tenancy.available() a(tenant_id, organization_id, account_id, role, policy_version)   WHERE (a.tenant_id = tenancy.selected()))))`

## organizations.organizations

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `name` | `text` | no | — | — |
| `created_by` | `uuid` | no | — | — |
| `provisioning_key` | `uuid` | no | — | — |
| `active` | `boolean` | no | `true` | — |
| `policy_version` | `bigint` | no | `1` | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `organizations_name_check` — `CHECK (((length(name) >= 1) AND (length(name) <= 160)))`
- `organizations_created_by_fkey` — `FOREIGN KEY (created_by) REFERENCES identity.principals(id)`
- `organizations_pkey` — `PRIMARY KEY (id)`
- `organizations_created_by_provisioning_key_key` — `UNIQUE (created_by, provisioning_key)`

## telemetry.channels

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `asset_id` | `uuid` | no | — | — |
| `sensor_key` | `text` | no | — | — |
| `unit` | `text` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `channels_sensor_key_check` — `CHECK (((char_length(sensor_key) >= 1) AND (char_length(sensor_key) <= 100)))`
- `channels_unit_check` — `CHECK (((char_length(unit) >= 1) AND (char_length(unit) <= 32)))`
- `channels_tenant_id_workspace_id_asset_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, asset_id) REFERENCES assets.registry(tenant_id, workspace_id, id)`
- `channels_pkey` — `PRIMARY KEY (id)`
- `channels_asset_id_sensor_key_key` — `UNIQUE (asset_id, sensor_key)`
- `channels_tenant_id_workspace_id_id_key` — `UNIQUE (tenant_id, workspace_id, id)`

Policies

- `scoped_insert` INSERT for axios_runtime with check `(access.operations_scope('telemetry'::text, tenant_id, workspace_id, 'operations.write'::text) AND (EXISTS ( SELECT    FROM assets.registry a   WHERE (a.id = channels.asset_id))))`
- `scoped_read` SELECT for axios_runtime using `(access.operations_scope('telemetry'::text, tenant_id, workspace_id, 'operations.read'::text) AND (EXISTS ( SELECT    FROM assets.registry a   WHERE (a.id = channels.asset_id))))`

## telemetry.observations

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `channel_id` | `uuid` | no | — | — |
| `source_event_key` | `text` | no | — | — |
| `origin` | `text` | no | — | — |
| `observed_at` | `timestamp with time zone` | no | — | — |
| `received_at` | `timestamp with time zone` | no | `now()` | — |
| `value` | `double precision` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `observations_origin_check` — `CHECK ((origin = ANY (ARRAY['simulated'::text, 'historical'::text, 'live'::text])))`
- `observations_source_event_key_check` — `CHECK (((char_length(source_event_key) >= 1) AND (char_length(source_event_key) <= 120)))`
- `observations_value_check` — `CHECK (((value > '-Infinity'::double precision) AND (value < 'Infinity'::double precision)))`
- `observations_tenant_id_workspace_id_channel_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, channel_id) REFERENCES telemetry.channels(tenant_id, workspace_id, id)`
- `observations_pkey` — `PRIMARY KEY (id)`
- `observations_channel_id_source_event_key_key` — `UNIQUE (channel_id, source_event_key)`
- `observations_tenant_id_workspace_id_channel_id_id_key` — `UNIQUE (tenant_id, workspace_id, channel_id, id)`

Additional indexes

- `telemetry.observations_series` — `CREATE INDEX observations_series ON telemetry.observations USING btree (channel_id, origin, observed_at DESC, id)`

Policies

- `scoped_insert` INSERT for axios_runtime with check `(access.operations_scope('telemetry'::text, tenant_id, workspace_id, 'operations.write'::text) AND (EXISTS ( SELECT    FROM telemetry.channels c   WHERE (c.id = observations.channel_id))))`
- `scoped_read` SELECT for axios_runtime using `(access.operations_scope('telemetry'::text, tenant_id, workspace_id, 'operations.read'::text) AND (EXISTS ( SELECT    FROM telemetry.channels c   WHERE (c.id = observations.channel_id))))`

## tenancy.tenants

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `organization_id` | `uuid` | yes | — | — |
| `account_id` | `uuid` | yes | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres}`.

Constraints

- `tenants_check` — `CHECK ((num_nonnulls(organization_id, account_id) = 1))`
- `tenants_account_id_fkey` — `FOREIGN KEY (account_id) REFERENCES consumer.accounts(id)`
- `tenants_organization_id_fkey` — `FOREIGN KEY (organization_id) REFERENCES organizations.organizations(id)`
- `tenants_pkey` — `PRIMARY KEY (id)`
- `tenants_account_id_key` — `UNIQUE (account_id)`
- `tenants_organization_id_key` — `UNIQUE (organization_id)`

## tenancy.workspaces

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `name` | `text` | no | — | — |
| `created_at` | `timestamp with time zone` | no | `now()` | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=r/postgres}`.

Constraints

- `workspaces_tenant_id_fkey` — `FOREIGN KEY (tenant_id) REFERENCES tenancy.tenants(id)`
- `workspaces_pkey` — `PRIMARY KEY (id)`
- `workspaces_tenant_id_id_key` — `UNIQUE (tenant_id, id)`

Policies

- `workspace_scope` SELECT for axios_runtime using `((tenant_id = tenancy.selected()) AND access.allowed('workspace.read'::text))`

## voice.preferences

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `owner_id` | `uuid` | no | — | — |
| `retain_days` | `smallint` | no | `0` | `{axios_runtime=w/postgres}` |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `preferences_retain_days_check` — `CHECK ((retain_days = ANY (ARRAY[0, 7, 30])))`
- `preferences_owner_id_fkey` — `FOREIGN KEY (owner_id) REFERENCES identity.principals(id)`
- `preferences_tenant_id_workspace_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id) REFERENCES tenancy.workspaces(tenant_id, id)`
- `preferences_pkey` — `PRIMARY KEY (tenant_id, workspace_id, owner_id)`

Policies

- `voice_pref` ALL for axios_runtime using `((owner_id = identity.actor()) AND knowledge.in_scope(tenant_id, workspace_id))`

## voice.sessions

Base table · RLS enabled.

| Column | PostgreSQL type | Nullable | Default or generation expression | Column grants |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | — |
| `tenant_id` | `uuid` | no | — | — |
| `workspace_id` | `uuid` | no | — | — |
| `owner_id` | `uuid` | no | — | — |
| `conversation_id` | `uuid` | no | — | — |
| `consent_at` | `timestamp with time zone` | no | `now()` | — |
| `expires_at` | `timestamp with time zone` | no | — | — |

Table ACL `{postgres=arwdDxtm/postgres,axios_runtime=ar/postgres}`.

Constraints

- `sessions_check` — `CHECK ((expires_at <= (consent_at + '30 days'::interval)))`
- `sessions_owner_id_fkey` — `FOREIGN KEY (owner_id) REFERENCES identity.principals(id)`
- `sessions_tenant_id_workspace_id_conversation_id_fkey` — `FOREIGN KEY (tenant_id, workspace_id, conversation_id) REFERENCES knowledge.conversations(tenant_id, workspace_id, id) ON DELETE CASCADE`
- `sessions_pkey` — `PRIMARY KEY (id)`
- `sessions_conversation_id_key` — `UNIQUE (conversation_id)`

Additional indexes

- `voice.voice_expiry` — `CREATE INDEX voice_expiry ON voice.sessions USING btree (expires_at)`

Policies

- `voice_owner` ALL for axios_runtime using `((owner_id = identity.actor()) AND knowledge.in_scope(tenant_id, workspace_id))` with check `((owner_id = identity.actor()) AND knowledge.in_scope(tenant_id, workspace_id) AND (EXISTS ( SELECT    FROM knowledge.conversations c   WHERE ((c.id = sessions.conversation_id) AND (c.owner_id = identity.actor())))))`

## Data Intelligence extension

Migration `014_01_data_intelligence.sql` adds the optional Integration Service records below. OpenMetadata retains ownership of dataset metadata, lineage, glossary and quality results.

| Relation | Identifiers and persisted data |
| --- | --- |
| `integrations.metadata_connections` | Composite tenant/workspace key and registration timestamp. The server-owned origin mapping stays in the adapter's configuration. |
| `integrations.metadata_credentials` | Tenant/workspace/principal key, encrypted OpenMetadata user credential, and rotation timestamp. The owning principal is the only runtime reader. |
| `integrations.metadata_asset_links` | Tenant/workspace, external OpenMetadata table UUID and canonical Axios asset UUID. The canonical asset must belong to the same workspace. |

