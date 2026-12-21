# Jobs and events

AxiosAI uses durable PostgreSQL jobs for indexing, graph synchronization and email delivery. A queued job records work that can outlive the request that created it.

## Follow an issue notification

```flow
The inbox entry and email delivery have separate outcomes. The SMTP step requires opt-in and a configured worker.
module|Issues router|Changes ticket status
SQL · transactional trigger
store|PostgreSQL|Recipient notification
SQL · eligible email delivery
queue|Delivery queue|Pending work
async · claim with a lease
service|Knowledge worker|Delivery loop
SMTP over TLS · send message
external|Mail server|Accept or reject
```

An in-app event can be visible while an email is waiting for delivery. The worker records outcomes, retries temporary failures within a limit and handles permanent rejection separately.

## Recover interrupted processing

The [index worker](/docs/ingestion) claims a job and supplies a lease token when recording progress and publishing. A stale worker must stop when it loses the lease. The [graph worker](/docs/knowledge) independently claims projection revisions and renews its lease during extraction.

Check queue age, attempts and the failing stage before retrying. An [integration workflow](/docs/workflows) waiting for a human decision needs explicit action even when all workers are healthy.
