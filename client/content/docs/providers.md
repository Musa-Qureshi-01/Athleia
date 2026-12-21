# Models and embeddings

Embedding models create vectors for retrieval. A generation model writes an answer from selected evidence. Configure and test these paths independently.

## Choose a generation route

For an approved Ollama-compatible server, set `AXIOS_KNOWLEDGE_MODEL_URL` to its origin and `AXIOS_KNOWLEDGE_MODEL` to an installed model. The gateway posts messages to `/api/chat`.

For hosted generation, configure the [Assistant service](/docs/generation) and choose one provider on both processes.

- `groq` uses `GROQ_API_KEY`.
- `gemini` uses `GEMINI_API_KEY`.
- `openrouter` uses `OPENROUTER_API_KEY_1` or `OPENROUTER_API_KEY_2`.

Hosted requests can include source excerpts, user text and recent history. Confirm that the selected provider is approved for that data. A visible model name reflects configuration. Verify it by asking a question with known evidence.

## Match index and query encoders

The default local profile uses deterministic 384-dimensional hashed features. For offline model inference, supply `AXIOS_EMBEDDING_LOCAL_DIR` with compatible `tokenizer.json` and `model.onnx` files and install the required runtime dependencies.

For `AXIOS_EMBEDDING_PROVIDER` set to `ollama`, provide `AXIOS_EMBEDDING_URL`, `AXIOS_EMBEDDING_MODEL` and `AXIOS_EMBEDDING_DIGEST`. The encoder checks the installed revision before embedding. Use the same model on the gateway and worker. Reindex affected versions after changing the encoder.

## Add reranking

Set `AXIOS_SEARCH_RERANK` to `on` and configure `AXIOS_RERANK_MODEL_DIR` for the local passage scorer. Compare [retrieval](/docs/retrieval) on the same queries and index before and after enabling it. Check for degraded results if ranking appears unchanged.
