# Data Intelligence

Data Intelligence lets organization members inspect catalog resources, owners, definitions, dependencies and quality results in OpenMetadata.

## Open a resource

Confirm that the workspace has [OpenMetadata access](/docs/openmetadata) and that your account is connected. In **Data Catalog**, search for a table by full name. Select it to inspect owners, classifications, related terms and schema. Follow a glossary term for its business definition.

## Check impact and quality

Choose **View lineage** to trace upstream inputs and downstream dependents. Select a relationship to inspect recorded column mappings. If the view indicates more dependencies, select the next resource and continue.

Choose **View quality** to compare the latest checks with the profile time. Missing results may mean no profile has run or the account cannot read it. Check the source catalog before drawing conclusions.

## Ask about a table

With query access, select **Ask Axios about this table** and ask **Who owns this table?** The metadata question uses a scoped catalog lookup. It can also return recorded checks and lineage. If several resources match, select a resource directly. In evaluation the catalog is a preview and live queries are disabled.
