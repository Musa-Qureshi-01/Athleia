# Retrieval and generation

The gateway ranks current, readable passages and rechecks the evidence before saving an Assistant answer.

## Rank candidates

The planner normalizes the question and identifies terms and tags. Comparison queries can produce separate search branches. Hybrid retrieval combines lexical and dense rankings. An enabled graph can add a ranking based on authorized anchors.

Reciprocal rank fusion adds `1 / (k + rank)` for each appearance of a passage. A passage near the top of several lists can outrank one that appears only once. An optional local reranker can reorder candidates within the available budget.

Dense candidates must match the encoder revision. With the default hashed encoder, the query also needs lexical support from the identifier, title or text index. This reduces false matches when unrelated words share a vector feature.

## Build a turn

```flow
A live Assistant turn with evidence and configured inference. The final check covers new passages and evidence carried forward from history.
module|Chat router|Start a pending turn
Python · hybrid search
module|Retriever|Matches and nearby passages
SQL · record citations and validate evidence
store|PostgreSQL|Live source identifiers
SQL result · checked evidence
module|Prompt builder|Question, excerpts and history
HTTP · inference
service|Configured model path|Local server or Assistant service
HTTP · answer
module|Chat router|Recheck evidence
SQL · complete turn
store|PostgreSQL|Message and citations
```

Chat requests up to four matches and can include neighboring passages. Up to six recent completed messages with valid evidence can contribute context. If there is no evidence lineage, chat returns an insufficient-evidence response without invoking a model.

## Interpret degraded results

A dense-only request can fail if the encoder is unavailable. Hybrid mode can continue with other rankings. An unavailable graph or reranker can also reduce the signals used. Check [model configuration](/docs/providers) before comparing results across environments.
