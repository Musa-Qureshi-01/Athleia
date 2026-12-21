# Observability

Gateway probes answer different operational questions. Check the dependency that owns the failing step before restarting the whole stack.

## Interpret health checks

- **Liveness** establishes that the process answers.
- **Readiness** checks the restricted database login, a schema milestone and a Redis ping within a time budget. It cannot verify every migration.
- **Knowledge readiness** checks knowledge dependencies including private storage. Queue statistics require a separate monitor login. Missing statistics do not mean an empty queue.
- **Upstream health** reports registered service instances. Test a real indexed passage and a grounded answer separately.

## Follow a failure

Record the request ID, time, response status and job stage. Correlate gateway and service logs without copying document content or credentials. Compare pending work with worker progress. Distinguish a rejected request from a provider timeout or a failed publication.

## Configure instrumentation

The optional `infra/compose.observability.yml` stack includes Prometheus, Grafana, Tempo and Loki. Keep operator metrics private. `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` enables trace export where initialized. `AXIOS_TRACE_SAMPLE_RATE` controls sampling. Confirm spans reach the collector before relying on traces for [staging verification](/docs/deployment).
