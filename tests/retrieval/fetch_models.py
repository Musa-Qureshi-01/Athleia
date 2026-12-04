"""Provision pinned CPU weights for local evaluation. Retrieval itself always runs offline."""

from hashlib import file_digest
from pathlib import Path
import shutil
from tempfile import NamedTemporaryFile
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2] / "tmp/task06"
MODELS = [
    (
        "embed",
        "sentence-transformers/all-MiniLM-L6-v2",
        "1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
        "b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21",
        "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037",
    ),
    (
        "rank",
        "cross-encoder/ms-marco-MiniLM-L6-v2",
        "233902d25c440f23af6f7d6e94d2946bac0bee0a",
        "c80a8b34256ea453093d612e3ac48d3d965a0c0a48c7906709af8b8e28461bf9",
        "d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66",
    ),
]


def digest(path):
    with path.open("rb") as f:
        return file_digest(f, "sha256").hexdigest()


def main():
    for role, repo, rev, weights, tokens in MODELS:
        directory = ROOT / role
        directory.mkdir(parents=True, exist_ok=True)
        for name, remote, expected in [
            ("model.onnx", "onnx/model_quint8_avx2.onnx", weights),
            ("tokenizer.json", "tokenizer.json", tokens),
        ]:
            dest = directory / name
            if dest.is_file() and digest(dest) == expected:
                continue
            with NamedTemporaryFile(dir=directory, delete=False) as temp:
                staged = Path(temp.name)
            try:
                with urlopen(
                    f"https://huggingface.co/{repo}/resolve/{rev}/{remote}?download=true",
                    timeout=90,
                ) as source, staged.open("wb") as out:
                    shutil.copyfileobj(source, out)
                if digest(staged) != expected:
                    raise ValueError(f"Unexpected digest for {repo}/{remote}")
                staged.replace(dest)
            finally:
                staged.unlink(missing_ok=True)
        print(f"{role}: {repo}@{rev}")


if __name__ == "__main__":
    main()
