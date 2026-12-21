# Testing and debugging

Test the client and Python applications independently, then verify an end-to-end workflow with disposable data.

## Check the website

From `client` after `npm ci`, run the project lint, TypeScript and production build checks.

```bash
npm run lint
npx tsc --noEmit
npm run build
```

Check the Company menu on desktop and mobile. Search for a page, follow a heading link and copy a command. Compare dark and light themes at narrow widths.

## Run the foundation suite

The Linux CI job uses Python 3.12, PostgreSQL 18 tools including `initdb` and `pg_ctl`, pgvector, Redis and Neo4j. Configure disposable test stores using `AXIOS_TEST_REDIS_URL`, `AXIOS_GRAPH_TEST_URI` and `AXIOS_GRAPH_TEST_PASSWORD`. Use the [development dependencies](/docs/development) and set `PYTEST_DISABLE_PLUGIN_AUTOLOAD` to `1`.

```bash
python -m pytest -p pytest_asyncio.plugin tests/foundation tests/test_workos_auth.py tests/ingestion tests/retrieval -q -rs
```

Review skips before interpreting the results. The foundation fixtures create a temporary cluster. The ingestion corpus and retrieval judgments support tests in the foundation suite. For service-specific regression tests, use the isolated environments in `.github/workflows/release-quality.yml`.

## Debug the boundary

Start with the first failing assertion. If the client succeeds but search fails, compare the active workspace, job completion and encoder profiles. Correlate request IDs with [health checks and traces](/docs/observability). A local benchmark under one fixture does not establish capacity for a different deployment.
