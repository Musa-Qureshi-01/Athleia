# Standalone maintenance

The standalone Maintenance service demonstrates an analysis workflow for an equipment identifier. Its history and equipment tools include fixed examples.

## Understand the output

The workflow gathers history, checks deterministic patterns, requests model reasoning and constructs risk and recommendation records. The repository supports findings and dashboard views. A failed model call can yield fixed fallback text.

## Keep fixtures separate

For isolated development, configure the service's `DATABASE_URL`, `LLM_PROVIDER` and matching credentials and install its project dependencies. Inspect the tools in `services/maintenance-service/app/tools` before evaluating results. These examples cannot establish equipment condition or remaining life. For recorded workspace measurements, use [Telemetry](/docs/telemetry).
