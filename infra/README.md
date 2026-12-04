# Axios local Docker services

Docker Desktop groups PostgreSQL, Redis and Neo4j under the Compose project **axios**. Add future containers under `services` in [compose.yml](compose.yml) to give them the same project, network and lifecycle. Containers on that network can use `postgres:5432`, `redis:6379` and `neo4j:7687`. The local gateway and Knowledge Service can keep their current loopback settings.

| Service | Host address |
| --- | --- |
| PostgreSQL | `127.0.0.1:55483` |
| Redis | `127.0.0.1:56383` |
| Neo4j Bolt | `127.0.0.1:7687` |

## This workstation

Run the following from the repository root. The ignored environment file contains local credentials and the existing volume names. The override attaches those volumes to the new project.

```powershell
docker compose --env-file tmp/local-auth/axios-compose.env -f infra/compose.yml -f infra/compose.existing.yml up -d --wait
docker compose --env-file tmp/local-auth/axios-compose.env -f infra/compose.yml -f infra/compose.existing.yml ps
```

Use the same file arguments with `stop` to pause the stack while retaining its storage.

## Fresh installation

Create a private environment file with `POSTGRES_PASSWORD`, `LOCAL_REDIS_PASSWORD` and `AXIOS_NEO4J_PASSWORD`. Run `docker compose --env-file <private-env-file> -f infra/compose.yml up -d --wait` to create new named volumes. Apply the existing [PostgreSQL migrations](../docs/database/operations.md) and configure service logins before starting the gateway and workers.

## Local verification containers

Use [compose.verification.yml](compose.verification.yml) when a test needs disposable data services. The optional `verify` profile gives them the same `axios` project label in Docker Desktop and puts them on an isolated network with separate loopback ports. Supply fixture-only passwords in an ignored environment file. The persistent development services use their own definitions and volumes.

```powershell
docker compose -p axios --env-file <fixture-env-file> -f infra/compose.verification.yml --profile verify up -d
docker compose -p axios --env-file <fixture-env-file> -f infra/compose.verification.yml --profile verify stop verify-postgres verify-redis verify-test-redis verify-neo4j
docker compose -p axios --env-file <fixture-env-file> -f infra/compose.verification.yml --profile verify rm -f -v verify-postgres verify-redis verify-test-redis verify-neo4j
```

Name verification services separately from their development counterparts. For a one-off harness use `docker compose run --rm` against its profile service. Keep fixture teardown scoped to named verification services so the normal `axios` project stays running.

## Local realtime Voice

The optional LiveKit transport and Voice agent run under the same `axios` Docker project. The existing gateway and loopback Voice API handle authorization and token issuance. Follow the [Voice provider setup](../docs/task11/voice-providers.md) to fill the backend environment file and start the local services.

## Staged release stack

[compose.release.yml](compose.release.yml) packages the Console, Nginx edge and per-replica gateway. [compose.observability.yml](compose.observability.yml) adds private Prometheus, Grafana, Tempo and Loki. This deployment consumes stage-specific PostgreSQL, Redis and object storage endpoints. The [Task 12 runbooks](../docs/task12/runbooks.md) cover secrets, migration, restore, promotion and rollback.
