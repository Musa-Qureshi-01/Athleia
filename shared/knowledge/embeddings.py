"""Batched, version-bound 384-dimensional embeddings shared by indexing and queries."""

import math
import os
import re

import httpx
from .indexing import encode


class Embeddings:
    def __init__(self, timeout=None):
        self.timeout = timeout
        self.provider = os.getenv("AXIOS_EMBEDDING_PROVIDER", "local")
        self.model_id = "axios-hash-v1"
        self.local = None
        if self.provider == "local":
            directory = os.getenv("AXIOS_EMBEDDING_LOCAL_DIR")
            if directory:
                from .local_models import local_model

                self.local = local_model(directory, "embed")
                self.model_id = self.local.id
            return
        if self.provider != "ollama":
            raise ValueError("Unknown embedding provider")
        self.url = os.environ["AXIOS_EMBEDDING_URL"].rstrip("/")
        self.name = os.environ["AXIOS_EMBEDDING_MODEL"]
        digest = os.environ["AXIOS_EMBEDDING_DIGEST"]
        if not re.fullmatch("[0-9a-f]{64}", digest):
            raise ValueError("Immutable model digest required")
        with httpx.Client(timeout=self.timeout or 8, trust_env=False) as client:
            reply = client.get(self.url + "/api/tags")
            reply.raise_for_status()
            if not any(
                m.get("name") == self.name and m.get("digest") == digest
                for m in reply.json()["models"]
            ):
                raise ValueError("Embedding model revision unavailable")
        self.model_id = "ollama:" + digest

    def batch(self, texts):
        if self.provider == "local":
            return self.local.embed(texts) if self.local else [encode(t) for t in texts]
        with httpx.Client(timeout=self.timeout or 25, trust_env=False) as client:
            response = client.post(
                self.url + "/api/embed",
                json={"model": self.name, "input": texts, "truncate": False},
            )
            response.raise_for_status()
            vectors = response.json()["embeddings"]
        if len(vectors) != len(texts) or any(
            len(v) != 384 or not all(math.isfinite(n) for n in v) for v in vectors
        ):
            raise ValueError("Incompatible embedding result")
        return vectors
