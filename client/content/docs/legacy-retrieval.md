# Standalone retrieval

The standalone Retrieval service searches records in its own index. The repository directory is spelled `services/retrievel-service`.

## Understand the ranking

The search handler receives a query, filters and search type. The retriever loads candidate records through its database session. Sparse search scores terms. Dense search compares deterministic hashed word vectors using cosine similarity. Hybrid runs both paths and combines rankings.

## Check the index

Configure the service database, private service key and matching index dimensions. Use the service's indexing route with test data in an isolated environment before testing search. Empty results can indicate a different database or tenant. A configured embedding model name alone does not prove learned inference. For console results, inspect [workspace retrieval](/docs/retrieval).
