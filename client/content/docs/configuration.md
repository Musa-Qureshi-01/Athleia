# Environment setup

Configuration depends on which process reads a setting. Keep private values out of the client, source control and shared terminal output.

## Select the configuration source

`run_services.py` reads simple `NAME=value` lines from the root `.env` and sets them in its environment. Values there can override existing settings. When starting individual processes, supply their environment explicitly. The gateway also reads its own settings file. Use `infra/release/gateway.env.example` as a list of server settings for staging.

Set `NEXT_PUBLIC_GATEWAY_URL` for a separately hosted client before building. The local default is `http://localhost:8000`. Keep public client variables free of credentials.

## Prepare service identities

After [migrations](/docs/database), supply dedicated PostgreSQL logins for each process.

- `AXIOS_RUNTIME_DSN` belongs to the gateway. Set `AXIOS_REDIS_URL` to the local admission store and `AXIOS_CONSOLE_ORIGINS` to the allowed browser origins.
- `AXIOS_WORKER_DSN` enables the index worker. `AXIOS_KNOWLEDGE_MONITOR_DSN` is optional for queue statistics.
- `AXIOS_GRAPH_DSN` enables the separate [graph worker](/docs/knowledge). Service-local `DATABASE_URL` settings do not replace the gateway or worker logins.
- Configure distinct `AXIOS_SERVICE_KEY_*` credentials for private service calls. Match each key only between the calling gateway and the intended service. Reserve `AXIOS_OPERATOR_KEY` for operators.

## Configure files and identity

For local storage set `AXIOS_OBJECT_BACKEND` to `local` and `AXIOS_PRIVATE_OBJECT_ROOT` to an existing private absolute directory accessible to the gateway and worker. For S3 set the backend to `s3`, provide `AXIOS_OBJECT_BUCKET` and scoped role credentials. Verify read, write and cleanup access in a test bucket.

Configure both [WorkOS realms](/docs/identity). For local sign-in register `http://localhost:3000/auth/callback`. Finish with [model configuration](/docs/providers) if you need generated answers.
