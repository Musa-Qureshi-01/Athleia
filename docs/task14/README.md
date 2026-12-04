# Data Intelligence

Data Intelligence is an optional, organization-only Console section. It provides Overview and connection settings, Data Catalog, Data Lineage, Data Quality, Business Glossary and Data Governance. The sidebar displays the section only when the gateway returns the tenant's explicit entitlement and the user has workspace read access. The existing launcher stays focused on its current applications.

Axios uses OpenMetadata **2.0.10** for structured catalog, lineage, profiler, quality and glossary records. The standard document upload, search, Assistant and Voice paths have no dependency on the optional service. An explicit Assistant metadata question uses live, source-cited read tools. Axios does not send metadata descriptions to an LLM or persist the resulting answers in document conversation history.

- [Architecture and API](architecture.md)
- [Local setup and operations](operations.md)
- [Verification and limits](verification.md)

The prior public release blockers remain in effect. [Task 13A.1 release assessment](../task13a1/verification.md)
