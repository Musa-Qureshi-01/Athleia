# Metadata service

The Data Intelligence service is a private adapter between workspace requests and a tenant's assigned OpenMetadata instance.

## Follow a read

```flow
A catalog request uses the signed-in member's OpenMetadata identity. The adapter filters the fields and relationships returned to the gateway.
client|Data Catalog|Search or selected resource
HTTP · scoped request
module|Gateway|Check app, connection and user
HTTP · typed metadata operation
service|Metadata adapter|Resolve assigned origin
HTTP GET · user credential
external|OpenMetadata|Authorized catalog records
HTTP · native response
service|Metadata adapter|Filter records and build citations
```

The adapter checks the account email and rejects administrator accounts. Search hits are resolved against visible entities. Lineage edges must have visible endpoints. Quality reads return selected profile measurements and test results.

## Configure the adapter

Follow [OpenMetadata setup](/docs/openmetadata) for origin mapping, service credentials and registration. If the runtime is healthy but access fails, check the user's native permissions and token expiry.

[Data questions](/docs/data) use explicit metadata lookups and formatting in the gateway. Native ingestion, scheduling and profiling stay in OpenMetadata. The adapter does not execute arbitrary SQL against the source database.
