# Workspace isolation

AxiosAI evaluates workspace access at the gateway and again when reading protected data. Authentication alone does not grant access to every document in a tenant.

## Resolve the scope

The gateway resolves the session, active membership, tenant, workspace, permissions and enabled applications. The knowledge module opens a scoped transaction and sets workspace context for database policy checks. The runtime login must remain separate from schema owners and migration users.

PostgreSQL row-level security (RLS) limits which protected rows a transaction can read or change. Source visibility can depend on ownership, explicit grants, workspace visibility or a collection. A link or object identifier alone grants no access.

## Check the evidence again

Search uses live passages. Graph reads are restricted to visible source support. Chat checks evidence before inference and again before completing the turn. History selection excludes prior messages backed by passages that are no longer live. Check [version history](/docs/documents) if a previously cited source disappears.

## Protect stored and transmitted data

Keep original objects private. Store OAuth credentials and personal catalog tokens using the gateway's connector encryption configuration. Limit service credentials to their owners. Review [model](/docs/providers) and [speech](/docs/voice-setup) destinations before enabling them. Revoking workspace access cannot recall material already downloaded or sent to an external provider.
