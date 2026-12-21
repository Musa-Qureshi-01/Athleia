# Local development

You can run the Next.js website and documentation independently. The workspace also needs a gateway, backing services and account configuration.

## Start the site

Use the repository checkout and Node.js 22 with npm, matching the console CI job. From the repository root run the following in a terminal.

```bash
cd client
npm ci
npm run dev
```

Open [Documentation](/docs) on the local site at `http://localhost:3000/docs`. The first build may need network access to fetch fonts. Leave this terminal open if you plan to run the backend separately.

## Install backend dependencies

Use a separate Python 3.12 environment. From the repository root in another terminal, install the gateway and test requirements.

```bash
python -m pip install -r gateway/requirements-dev.txt
```

Service applications have additional dependencies. Run the reasoning service's CI installation command from `services/reasoning-service`.

```bash
python -m pip install -r requirements.txt -r ../../gateway/requirements.txt
```

Maintenance uses its project manifest. Run the following from `services/maintenance-service` in its own test environment.

```bash
python -m pip install . -r ../../gateway/requirements.txt
```

## Prepare local stores

Install Docker with Compose. In a private root `.env` set `POSTGRES_PASSWORD`, `LOCAL_REDIS_PASSWORD` and `AXIOS_NEO4J_PASSWORD` for a fresh local project. From the repository root, start the data services.

```bash
docker compose --env-file .env -f infra/compose.yml up -d --wait
```

The base project starts PostgreSQL 18 with pgvector, Redis and Neo4j with persistent volumes. Review existing volumes before using it. Follow [environment setup](/docs/configuration), [database initialization](/docs/database) and [service startup](/docs/running) in that order.
