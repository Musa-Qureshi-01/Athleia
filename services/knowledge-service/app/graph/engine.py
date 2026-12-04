"""Convert Task 05 evidence to Graphify inputs without resolving links from uploaded files."""

import re
import tempfile
from collections import defaultdict
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from graphify.build import build_from_json
from graphify.extractors.markdown import extract_markdown


def uid(*parts):
    import json

    return str(uuid5(NAMESPACE_URL, json.dumps(parts, ensure_ascii=False)))


def heading(value):
    return re.sub(r"[^\w ./°%+:-]", " ", value).strip()[:180] or "Passage"


def extract(document, chunk, directory, semantic_model=None):
    """Every output assertion carries all chunks required to authorize it."""
    cid = chunk["id"]
    # Markdown has six heading levels. Keep the complete path in the last
    # section label when Task 05 supplies a deeper outline.
    sections = [
        heading(part) for part in (chunk["section"] or "Passage").split(" / ", 4)
    ]
    mentions = {m["name"]: m for m in chunk["mentions"]}
    path = directory / "passage.md"
    headings = ["#" * depth + " " + part for depth, part in enumerate(sections, 1)]
    child = "#" * (len(sections) + 1) + " "
    headings.extend(child + "Equipment " + heading(tag) for tag in mentions)
    figures = {"Figure block " + str(i): i for i in chunk.get("figures", [])}
    headings.extend(child + name for name in figures)
    path.write_text("\n".join(headings) + "\n", encoding="utf8")
    raw = extract_markdown(path)
    nodes = {n["id"]: n for n in raw["nodes"]}
    tags = {
        n["label"][10:]: n["id"]
        for n in nodes.values()
        if n["label"].startswith("Equipment ")
    }
    # A narrow grammar admits explicit industrial predicates. Modal assertions require review.
    if tags:
        names = "|".join(re.escape(t) for t in sorted(tags, key=len, reverse=True))
        pattern = rf"(?<![\w-])({names})\s+(?:(may|might|possibly)\s+)?(feeds?|controls?|monitors?|supplies|drives?|isolates?)\s+({names})(?![\w-])"
        for match in re.finditer(pattern, chunk["text"], re.I):
            lookup = {t.casefold(): key for t, key in tags.items()}
            raw["edges"].append(
                {
                    "source": lookup[match[1].casefold()],
                    "target": lookup[match[4].casefold()],
                    "relation": match[3].lower(),
                    "confidence": "INFERRED" if match[2] else "EXTRACTED",
                    "source_file": str(path),
                    "weight": 1,
                    "origin": "industrial-grammar",
                    "quote": match[0][:512],
                }
            )
    if chunk.get("kind") == "table":
        for row in chunk["text"].splitlines()[:128]:
            cells = [cell.strip() for cell in row.split("|")]
            if (
                len(cells) < 3
                or cells[0] not in tags
                or not re.fullmatch(r"[-+]?\d+(?:\.\d+)?", cells[1])
            ):
                continue
            if not re.fullmatch(r"[°%\w/.-]{1,16}", cells[2]):
                continue
            value = cells[1] + " " + cells[2]
            node = uid(cid, "measurement", value)
            raw["nodes"].append(
                {
                    "id": node,
                    "label": value,
                    "file_type": "document",
                    "source_file": str(path),
                }
            )
            raw["edges"].append(
                {
                    "source": tags[cells[0]],
                    "target": node,
                    "relation": "recorded_value",
                    "confidence": "EXTRACTED",
                    "source_file": str(path),
                    "origin": "table-row",
                    "quote": row[:512],
                }
            )
    if semantic_model:
        import os
        from urllib.parse import urlsplit
        from graphify.llm import extract_files_direct

        endpoint = urlsplit(os.environ.get("OLLAMA_BASE_URL", ""))
        if (
            endpoint.scheme not in {"http", "https"}
            or endpoint.hostname not in {"127.0.0.1", "localhost", "::1"}
            or endpoint.username
        ):
            raise ValueError("An explicit loopback Ollama endpoint is required")
        semantic_path = directory / "source.txt"
        semantic_path.write_text(chunk["text"], encoding="utf8")
        sem = extract_files_direct(
            [semantic_path], backend="ollama", model=semantic_model, root=directory
        )
        resolved = {}
        known = {name.casefold(): key for name, key in tags.items()}
        for n in sem["nodes"][:128]:
            label = str(n.get("label", "")).strip()[:180]
            if not label or not isinstance(n.get("id"), str):
                continue
            key = known.get(label.casefold())
            if key is None:
                key = uid(cid, "semantic", label)
                raw["nodes"].append(
                    {
                        "id": key,
                        "label": label,
                        "file_type": "concept",
                        "source_file": str(path),
                    }
                )
            resolved[n["id"]] = key
        for edge in sem["edges"][:256]:
            a, b = resolved.get(edge.get("source")), resolved.get(edge.get("target"))
            confidence = edge.get("confidence", "AMBIGUOUS")
            if (
                not a
                or not b
                or a == b
                or confidence not in {"EXTRACTED", "INFERRED", "AMBIGUOUS"}
            ):
                continue
            raw["edges"].append(
                {
                    "source": a,
                    "target": b,
                    "relation": str(edge.get("relation", "related"))[:100],
                    "confidence": confidence,
                    "source_file": str(path),
                    "origin": "semantic",
                    "weight": 1,
                }
            )

    def endpoint(graph, key):
        label = str(graph.nodes[key].get("label", ""))[:180]
        if label.startswith("Equipment ") and label[10:] in mentions:
            m = mentions[label[10:]]
            return m.get("asset") or m["id"], m["name"], m["id"]
        if graph.nodes[key].get("node_kind") == "page":
            return cid, chunk.get("kind") or "Passage", None
        return uid(document, cid, label), label, None

    facts = {}

    def append(
        a, b, kind, confidence, origin, proof, quote="", ident=None, verified=False
    ):
        if not a[1] or not b[1] or a[0] == b[0]:
            return
        assertion_id = ident or uid(cid, a[0], b[0], kind, origin, confidence)
        facts[assertion_id] = {
            "id": assertion_id,
            "a": a[0],
            "b": b[0],
            "al": a[1],
            "bl": b[1],
            "am": a[2],
            "bm": b[2],
            "kind": kind,
            "confidence": confidence,
            "source_ref": figures.get(b[1], chunk["block"]),
            "origin": origin,
            "chunk": cid,
            "proof": sorted(set(proof)),
            "quote": quote,
            "uncertain": origin == "semantic" or confidence != "EXTRACTED",
            "verified": verified,
        }

    # Upstream builds a DiGraph. Put different assertions for the same ordered
    # pair in separate builds so an inference cannot overwrite a sourced fact.
    pairs = defaultdict(dict)
    for edge in raw["edges"]:
        signature = (edge.get("relation"), edge.get("origin"), edge.get("confidence"))
        pairs[edge["source"], edge["target"]].setdefault(signature, edge)
    layers = [[] for _ in range(max((len(v) for v in pairs.values()), default=1))]
    for assertions in pairs.values():
        for layer, edge in zip(layers, assertions.values()):
            layer.append(edge)
    for layer in layers:
        graph = build_from_json(
            {**raw, "edges": layer}, directed=True, root=directory, dedup=False
        )
        for a, b, edge in graph.edges(data=True):
            append(
                endpoint(graph, a),
                endpoint(graph, b),
                str(edge.get("relation", "references"))[:100],
                str(edge.get("confidence", "INFERRED")),
                edge.get("origin", "markdown"),
                [cid],
                edge.get("quote", ""),
            )
    for e in chunk["legacy"]:
        append(
            (e["source"], e["source_name"], e["source"]),
            (e["target"], e["target_name"], e["target"]),
            e["kind"],
            "INFERRED",
            "legacy",
            [cid, e["source_chunk"], e["target_chunk"]],
            ident=e["id"],
            verified=e["confirmed"],
        )
    return list(facts.values())


def project(snapshot, model=None, heartbeat=None):
    with tempfile.TemporaryDirectory(prefix="axios-graph-") as tmp:
        result = []
        for chunk in snapshot["chunks"]:
            if heartbeat:
                heartbeat()
            result.extend(extract(snapshot["document"], chunk, Path(tmp), model))
        return result
