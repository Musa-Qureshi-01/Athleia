# Assistant service

The Assistant service provides stateless generation for hosted workspace models. The gateway owns conversation state, source selection and citation checks.

## Trace a hosted request

```flow
Only the hosted route passes through the Assistant service. The gateway can call an approved local model server directly.
module|Gateway chat|Assemble authorized context
HTTP · messages and configured model
service|Assistant service|Validate provider and model
Provider request · generate text
external|Hosted model|Groq, Gemini or OpenRouter
Provider response · text and usage when available
service|Assistant service|Validate output
HTTP · completion
module|Gateway chat|Recheck and save the turn
```

## Set the inference boundary

Match `AXIOS_KNOWLEDGE_PROVIDER` and `AXIOS_KNOWLEDGE_MODEL` on both processes. Configure the private Assistant service credential on both sides. Supply the provider key only to the Assistant process. See [Models and embeddings](/docs/providers).

The internal generation route accepts a bounded message list and checks the requested model against configuration. Other agent tools and provider adapters in the Assistant package are outside this path.

## Diagnose unavailable inference

Missing credentials, provider errors and empty output can make a turn unavailable. The gateway limits concurrency and pauses calls briefly after repeated failures. Check provider access and the exact model name. An offline mock response from a standalone adapter does not validate hosted inference.
