"""Offline CPU inference for the optional MiniLM embedding and passage ranking profiles."""

from functools import lru_cache
from hashlib import sha256, file_digest
from pathlib import Path
from threading import Timer, Lock
import numpy as np


class TextModel:
    def __init__(self, directory, role):
        import onnxruntime as ort
        from tokenizers import Tokenizer

        root = Path(directory)
        digest = sha256(
            ("axios-mean-l2-v1" if role == "embed" else "axios-logit-v1").encode()
        )
        for name in ("tokenizer.json", "model.onnx"):
            with (root / name).open("rb") as stream:
                digest.update(file_digest(stream, "sha256").digest())
        self.id = f"onnx-{role}:" + digest.hexdigest()
        self.tokenizer = Tokenizer.from_file(str(root / "tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=256 if role == "embed" else 384)
        self.tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        opts.inter_op_num_threads = 1
        self.session = ort.InferenceSession(
            str(root / "model.onnx"), opts, providers=["CPUExecutionProvider"]
        )

    def run(self, inputs):
        import onnxruntime as ort

        batch = self.tokenizer.encode_batch(inputs)
        features = {
            "input_ids": "ids",
            "attention_mask": "attention_mask",
            "token_type_ids": "type_ids",
        }
        feed = {
            i.name: np.asarray(
                [getattr(x, features[i.name]) for x in batch], dtype=np.int64
            )
            for i in self.session.get_inputs()
        }
        options = ort.RunOptions()
        timer = Timer(4, lambda: setattr(options, "terminate", True))
        timer.daemon = True
        timer.start()
        try:
            output = self.session.run(None, feed, options)[0]
        finally:
            timer.cancel()
        if not np.isfinite(output).all():
            raise ValueError("Invalid model output")
        return output, feed["attention_mask"]

    def embed(self, texts):
        output, mask = self.run(texts)
        vectors = (output * mask[:, :, None]).sum(axis=1) / np.maximum(
            mask.sum(axis=1, keepdims=True), 1
        )
        if vectors.shape != (len(texts), 384):
            raise ValueError("Expected 384-dimensional token embeddings")
        return (
            vectors / np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-12)
        ).tolist()

    def rank(self, query, texts):
        output, _ = self.run([(query, t) for t in texts])
        if output.shape != (len(texts), 1):
            raise ValueError("Expected one passage relevance logit per pair")
        return output[:, 0].tolist()


_load_lock = Lock()


@lru_cache(maxsize=4)
def _load(directory, role):
    return TextModel(directory, role)


def local_model(directory, role):
    with _load_lock:
        return _load(directory, role)
