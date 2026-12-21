# Staging and deployment

The release Compose stack packages the console, an Nginx edge and replicated gateways. Data services, workers and private inference dependencies require separate provisioning.

> The repository's release review records a public release hold. Extended load verification and container advisory review remain open. These instructions cover an isolated staging candidate.

## Prepare a candidate

Build the client and gateway from the repository root using the CI image definitions.

```bash
docker build -f infra/Dockerfile.api -t axios-gateway:ci .
docker build -t axios-console:ci client
```

Scan the images and use approved immutable digests in `AXIOS_GATEWAY_IMAGE` and `AXIOS_CONSOLE_IMAGE`. Prepare a private release file outside the checkout. Point `AXIOS_GATEWAY_ENV_FILE` at the private gateway configuration. Use verified PostgreSQL TLS, TLS Redis, private S3 storage, HTTPS callbacks and scoped identities. Back up data and review [migration compatibility](/docs/database).

## Validate staging

In a Bash shell set `RELEASE_FILE` to the absolute path of the candidate release file. Validate without printing resolved secrets, then start the staging project only in the intended isolated environment.

```bash
docker compose -p axios-staging --env-file "$RELEASE_FILE" -f infra/compose.release.yml config --quiet
docker compose -p axios-staging --env-file "$RELEASE_FILE" -f infra/compose.release.yml up -d --scale gateway=2 --wait
```

Place the edge behind a health-aware TLS ingress. Deploy workers and private services separately. Confirm both sign-in flows, source publication, permission changes, query results and enabled integrations. Check [observability](/docs/observability) during testing.

## Review production readiness

Resolve the recorded release gates and test restore procedures before promotion. Review `infra/release/rollout.sh` with the previous and candidate digest files. Reverting application images leaves the database schema in place. Confirm backward compatibility before relying on image rollback.
