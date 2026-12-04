"""Deterministic fixture encoder compatible with Axios' normalized 384-bin hash model."""

from hashlib import sha256
from math import sqrt
import re

TAG = re.compile(r"\b[A-Za-z0-9]+(?:[-_/][A-Za-z0-9]+)+\b")


def encode(text):
    vector = [0.0] * 384
    for word in text.lower().split():
        n = int.from_bytes(sha256(word.encode()).digest()[:4], "big")
        vector[n % 384] += (n % 1000) / 500 - 1
    length = sqrt(sum(x * x for x in vector))
    return [x / length for x in vector] if length else vector


def extract(data):
    text = data.decode("utf-8")
    offset = 0
    parts = []
    for page, body in enumerate(text.split("\f"), 1):
        for start in range(0, len(body), 1600):
            fragment = body[start : start + 1600]
            if not fragment.strip():
                continue
            parts.append(
                {
                    "ordinal": len(parts),
                    "page": page,
                    "offset": offset + start,
                    "text": fragment,
                    "section": f"Page {page}",
                    "tags": sorted({s.upper() for s in TAG.findall(fragment)}),
                    "vector": encode(fragment),
                }
            )
        offset += len(body) + 1
    return parts
