# System overview

AxiosAI serves the website and console from one Next.js application. A FastAPI gateway handles live workspace requests. Local evaluation matches files inside the browser after registration.

## System boundaries

```system
The gateway handles workspace requests. Each branch serves a different operation. Private services and model routes depend on configuration.
client|Next.js console|Browser
HTTP · workspace request
service|API gateway|Policy and domain routers
SQL · scoped transactions
store|PostgreSQL|Records and job queues
Redis protocol · limits
store|Redis|Admission and room state
Filesystem or S3 · objects
store|Private storage|Versioned source files
HTTP · hosted inference
service|Assistant|Model adapter
HTTP · evidence
service|Reasoning|Grounding evaluation
HTTP · graph reads
service|Knowledge|Neo4j projection queries
```

The [knowledge worker](/docs/ingestion) claims jobs asynchronously from PostgreSQL. It shares private object storage with the gateway. The optional Knowledge service projects a subset of source data to Neo4j. See [Data architecture](/docs/storage) for ownership and recovery boundaries.

## Follow a question

The gateway resolves the identity and workspace, ranks accessible passages and assembles a prompt. It can call an approved model server directly or delegate hosted inference to the [Assistant service](/docs/generation). Voice and MCP reuse the gateway's domain logic through separate transports.

## Deployment boundaries

A local launch starts multiple Python processes. The release Compose file packages the console, gateway and Nginx edge. Operators provision workers, stores and optional services separately. The [service directory](/docs/services) distinguishes those processes from imported modules.
