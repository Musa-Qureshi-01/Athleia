# Indexing and deletion

The PostgreSQL jobs table is the delivery queue. The version transition and its job commit atomically. A unique (version, operation) pair prevents duplicate delivery from creating additional work. No second write to Redis or a broker is needed. Redis continues to implement Task 03 access-rate controls. [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) · [PostgreSQL locking](https://www.postgresql.org/docs/18/explicit-locking.html)

A separate worker login obtains one eligible record with FOR UPDATE SKIP LOCKED. Claim commits a fresh random lease token, a three-minute deadline and the attempt count. The result contains the registry fields for only that object. Workers verify integrity, decode text, split form-feed pages and generate 1,600-character passages with original offsets. The normalized hash encoder produces one 384-value vector per passage. Up to 16 technical identifiers per passage produce unconfirmed co-mention suggestions.

Finish locks the document and job, checks state, token, live lease, tenant and uploader authority, then inserts the chunks and evidence and activates the revision in one transaction. A slower earlier revision cannot supersede a higher indexed ordinal. Failed attempts preserve the previous active revision. Readable prior versions remain valid evidence for historical conversations. The implemented generation boundary is an immutable version. A new extraction configuration requires a new revision of the same original and a separately registered model if the vector space changes.

| Failure | Recovery |
| --- | --- |
| Worker stops before claim | Pending job remains available. |
| Worker stops after claim | Lease expires. Another worker claims a new fence. Stale completions return false. |
| Object read, integrity or extraction fails | Safe error code, delay of five seconds times the attempt number, terminal failure at five attempts. |
| Index job is cancelled | Lease invalidated. Creator may retry an eligible cancelled or failed index job. |
| Source is deleted during work | Access closes immediately. A late completion cannot activate it. Purge retries deletion and removes derived records. |
| Interrupted purge | Object deletion is idempotent. Metadata persist until the cleanup transaction completes. Failed purges require operator attention. |
| Tenant is suspended | Index dispatch stops. An in-flight completion rechecks tenant and uploader. Purge remains eligible. |
| Unfinished upload expires | Claim schedules cleanup under the unique version/purge key. |

Start with one worker process and add workers only after measuring database connections, object latency, queue age and claim contention. A lease must cover the bounded text operation. Larger parsers need explicit heartbeat/extension and resource limits. The worker logs a job UUID and safe outcome. Source text and model prompts are excluded. Use indexed creation/scheduling timestamps and attempt counters for incident reconstruction.

A conversation accepts one in-flight generation at a time. A new turn marks an abandoned pending generation older than two minutes as failed before it proceeds.
