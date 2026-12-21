# Running services

The root supervisor runs the local client and Python applications. Start with [configured dependencies](/docs/development), a [migrated database](/docs/database) and private process settings.

## Build the parser

Run from the repository root with Docker available. The worker expects a local image and does not pull it during parsing.

```bash
docker build -t axios-parser:task05 shared/knowledge/parsers
```

## Launch the local stack

Check the manifests under each application in `run_services.py`. The default Python processes share the current interpreter or `AXIOS_PYTHON`. Install their dependencies before launching. The gateway requirements alone do not cover every application. If dependency pins conflict, launch affected services separately with compatible interpreters.

```bash
python run_services.py
```

The launcher starts retrieval, reasoning, ingestion, knowledge, compliance, maintenance, forms, Assistant and the gateway. It starts the client if port 3000 is free and adds the knowledge worker when `AXIOS_WORKER_DSN` is set. An occupied port is skipped, so confirm which process owns it. Use Ctrl+C to stop supervised processes.

[Voice](/docs/voice-setup) and [MCP](/docs/mcp) have optional launch flags and separate interpreters. [OpenMetadata](/docs/openmetadata) uses its own Compose profile.

## Run individual processes

For the worker, use a dedicated worker environment at the repository root.

```bash
python -m shared.knowledge.worker
```

For a Python web service, put the repository root on `PYTHONPATH` and use the application's directory as the working directory. For example, in `services/reasoning-service` with its database and service settings loaded, use the launcher's Uvicorn arguments.

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8002
```

Check `logs/port_8000.log` and `logs/knowledge_worker.log` when using the launcher. Confirm [readiness](/docs/observability), then test a [source and answer](/docs/first-source).
