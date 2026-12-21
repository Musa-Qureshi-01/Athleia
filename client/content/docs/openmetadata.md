# OpenMetadata setup

OpenMetadata supplies the native catalog for Data Intelligence. Each enabled organization needs an assigned instance and each member connects a personal account.

## Prepare the runtime

Apply the [data intelligence migration](/docs/database). Grant the `data-intelligence` application entitlement to the selected organization through the reviewed provisioning process. Map its tenant ID to the assigned instance in `AXIOS_METADATA_ORIGINS` on the adapter.

For a disposable local fixture, first ensure the ignored `tmp` directory exists at the repository root. Generate the configuration from the root. Replace the placeholder tenant in `tmp/task14/metadata.env` with the authorized test tenant before running the Compose command.

```powershell
python infra/release/prepare-metadata-fixture.py
docker compose --env-file tmp/task14/metadata.env -f infra/compose.data-intelligence.yml --profile data-intelligence up -d --build
```

Wait for the native migration job and server. Rotate bootstrap credentials before allowing access. Configure `AXIOS_METADATA_SERVICE_URL` on the gateway, match `AXIOS_SERVICE_KEY_METADATA` on both services and supply the gateway's connector encryption key.

## Register and connect

1. In the Data Intelligence overview, an organization administrator selects **Register assigned OpenMetadata instance**.
2. Each member supplies a personal OpenMetadata access token under **Connection settings** and selects **Connect account**. Use a non-admin account with the same work email and only the required read access.
3. Search for a known table in [Data Catalog](/docs/data). If results are missing, check the native ingestion run, account permissions and token expiry.

Use **Disconnect account** to remove the stored credential. Manage source schedules, profiles and tests in OpenMetadata. The [adapter](/docs/metadata) reads their results.
