# Reasoning service

The reasoning service evaluates a supplied set of workspace evidence. It returns a grounded answer, citations, intent and evaluation information.

## Follow the evidence

The gateway retrieves matches and neighboring passages, checks their source identifiers and sends the question and evidence to the private service over HTTP. Evidence carries source, page, offsets, generation and retrieval provenance.

The service selects a tool plan, classifies the inquiry, generates an answer and evaluates grounding. It can abstain when evidence is absent or too weak. The gateway rechecks access before returning the result. The console's [Grounded inquiry](/docs/intelligence) form currently uses the chat path instead.

## Configure and verify

Configure `SERVICE_URL_REASONING` if overriding service discovery, the matching reasoning service key, the service database and its `LLM_PROVIDER` settings. Verify the provider independently. The implementation includes fallback synthesis.

Trace persistence can roll back with a warning while the answer still returns. Check persistence separately when validating an audit trail. Transport errors can appear as service unavailability at the gateway.
