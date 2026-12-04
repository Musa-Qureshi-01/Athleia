"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { consoleRequest, message } from "@/lib/console-api";
import { SelectMenu } from "./SelectMenu";

type Doc = { id: string; name: string; active_version: string | null };
type Node = { id: string; label: string; community: number };
type Fact = {
  id: string;
  a: string;
  b: string;
  al: string;
  bl: string;
  kind: string;
  confidence: string;
  chunk: string;
  uncertain: boolean;
  confirmed: boolean;
  quote?: string;
};
type Source = {
  document_id: string;
  document_name: string;
  page: number;
  start_offset: number;
  version_id: string;
  excerpt: string;
};
type Graph = {
  nodes: Node[];
  relationships: Fact[];
  sources: Record<string, Source>;
  truncated: boolean;
};

export default function KnowledgeExplorer() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [doc, setDoc] = useState("");
  const [result, setResult] = useState<{
    key: string;
    graph?: Graph;
    error?: string;
  } | null>(null);
  const [seed, setSeed] = useState("");
  const [relation, setRelation] = useState("");
  const [depth, setDepth] = useState(2);
  const [uncertain, setUncertain] = useState(false);
  const [selected, setSelected] = useState("");
  const [active, setActive] = useState("");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [saving, setSaving] = useState(false);
  const [listRefresh, setListRefresh] = useState(0);
  const key = JSON.stringify([doc, seed, depth, uncertain, refresh]);
  const graph = result?.key === key ? result.graph : null;
  const failure = error || (result?.key === key && result.error);
  useEffect(() => {
    const c = new AbortController();
    consoleRequest<Doc[]>("ingest/documents?limit=200", { signal: c.signal })
      .then((rows) => {
        if (c.signal.aborted) return;
        setError("");
        const available = rows.filter((d) => d.active_version);
        setDocs(available);
        setDoc(available[0]?.id || "");
        setReady(true);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      });
    return () => c.abort();
  }, [listRefresh]);
  useEffect(() => {
    if (!doc) return;
    const c = new AbortController(),
      q = new URLSearchParams({
        document_id: doc,
        depth: String(depth),
        uncertain: String(uncertain),
      });
    if (seed) q.set("seed", seed);
    consoleRequest<Graph>("ingest/graph?" + q, { signal: c.signal })
      .then((g) => {
        if (!c.signal.aborted) {
          setResult({ key, graph: g });
          setSelected("");
          setActive("");
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setResult({ key, error: message(e) });
      });
    return () => c.abort();
  }, [doc, seed, depth, uncertain, key]);
  const facts = (graph?.relationships || []).filter(
    (f) => !relation || f.kind === relation,
  );
  const ids = new Set(facts.flatMap((f) => [f.a, f.b]));
  const nodes = (graph?.nodes || []).filter((n) => ids.has(n.id)).slice(0, 32);
  const pos = new Map(
    nodes.map((n, i) => {
      const a = (2 * Math.PI * i) / Math.max(1, nodes.length) - Math.PI / 2;
      return [n.id, { x: 285 + 205 * Math.cos(a), y: 155 + 112 * Math.sin(a) }];
    }),
  );
  const profile = nodes.find((n) => n.id === selected);
  const incident = facts.filter(
    (f) => !selected || f.a === selected || f.b === selected,
  );
  const fact = incident.find((f) => f.id === active) || incident[0];
  const source = fact && graph?.sources[fact.chunk];
  const choose = (id: string) => {
    setSelected(id);
    setActive("");
  };
  async function review(decision: string) {
    if (!fact || saving) return;
    setSaving(true);
    setError("");
    try {
      await consoleRequest("ingest/graph/review", {
        method: "PUT",
        body: JSON.stringify({
          fact_id: fact.id,
          chunk_id: fact.chunk,
          decision,
        }),
      });
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="ax-panel ax-explorer" aria-label="Knowledge Explorer">
      <h2>Knowledge Explorer</h2>
      {ready && !doc && !failure ? (
        <div className="ax-empty" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
          <div>
            <strong style={{ display: "block", color: "var(--text-primary)", marginBottom: 4 }}>
              No indexed documents yet
            </strong>
            <span>
              Upload and index a document in Document Intelligence to explore its entities and relationships.
            </span>
          </div>
          <Link className="ax-btn primary" href="/workspace/documents">
            Open Document Intelligence →
          </Link>
        </div>
      ) : (
      <>
      <div className="ax-graph-controls">
        <div>
          <span style={{ display: "block", fontSize: 12, fontWeight: 550, color: "var(--text-secondary)", marginBottom: 6 }}>
            Document
          </span>
          <SelectMenu
            ariaLabel="Document"
            minWidth={220}
            value={doc}
            options={docs.map((d) => ({ value: d.id, label: d.name }))}
            onChange={(val) => {
              setDoc(val);
              setSeed("");
              setRelation("");
            }}
          />
        </div>
        <div>
          <span style={{ display: "block", fontSize: 12, fontWeight: 550, color: "var(--text-secondary)", marginBottom: 6 }}>
            Relationship
          </span>
          <SelectMenu
            ariaLabel="Relationship"
            minWidth={190}
            value={relation}
            options={[
              { value: "", label: "All relationships" },
              ...Array.from(new Set(graph?.relationships.map((f) => f.kind))).map((k) => ({
                value: k,
                label: k,
              })),
            ]}
            onChange={(val) => {
              setRelation(val);
              setSelected("");
            }}
          />
        </div>
        <div>
          <span style={{ display: "block", fontSize: 12, fontWeight: 550, color: "var(--text-secondary)", marginBottom: 6 }}>
            Depth
          </span>
          <div className="ax-pill-group" role="group" aria-label="Traversal depth">
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                className="ax-pill"
                aria-pressed={depth === n}
                onClick={() => setDepth(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <label>
          <input
            type="checkbox"
            checked={uncertain}
            onChange={(e) => setUncertain(e.target.checked)}
          />{" "}
          Include unverified
        </label>
      </div>
      </>
      )}
      {failure && (
        <p role="alert">
          {failure}{" "}
          <button
            className="ax-btn"
            onClick={() => {
              setError("");
              if (doc) setRefresh((v) => v + 1);
              else setListRefresh((v) => v + 1);
            }}
          >
            Retry
          </button>
        </p>
      )}
      {!failure && !graph && doc && (
        <p role="status">Loading graph…</p>
      )}
      {graph &&
        (!nodes.length ? (
          <p>No synchronized relationships match this selection.</p>
        ) : (
          <div className="ax-graph-panes">
            <div>
              <svg
                viewBox="0 0 570 310"
                role="group"
                aria-label="Evidence graph"
              >
                {facts.map((f) => {
                  const a = pos.get(f.a),
                    b = pos.get(f.b);
                  return a && b ? (
                    <line
                      key={f.id}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="currentColor"
                      opacity={f.id === fact?.id ? 0.9 : 0.24}
                      strokeDasharray={
                        f.uncertain && !f.confirmed ? "5 4" : undefined
                      }
                    />
                  ) : null;
                })}
                {nodes.map((n) => {
                  const p = pos.get(n.id)!;
                  return (
                    <g
                      key={n.id}
                      role="button"
                      tabIndex={0}
                      aria-label={n.label}
                      onClick={() => choose(n.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          choose(n.id);
                        }
                      }}
                    >
                      <title>{n.label}</title>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={n.id === selected ? 9 : 6}
                        fill={
                          ["var(--accent)", "#789594", "#c49353", "#9c829e"][
                            n.community % 4
                          ]
                        }
                      />
                      <text
                        x={p.x}
                        y={p.y + 19}
                        textAnchor="middle"
                        fill="currentColor"
                        fontSize="11"
                      >
                        {n.label.slice(0, 22)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              {(graph.truncated || ids.size > 32) && (
                <p>
                  Showing a bounded graph. Select an entity to focus the view.
                </p>
              )}
              {seed && (
                <button className="ax-btn" onClick={() => setSeed("")}>
                  Show document graph
                </button>
              )}
            </div>
            <aside>
              <h3>{profile?.label || "Source inspector"}</h3>
              {profile && (
                <p>
                  Community {profile.community + 1} ·{" "}
                  <button
                    className="ax-btn"
                    onClick={() => setSeed(profile.id)}
                  >
                    Explore connections
                  </button>
                </p>
              )}
              <label>
                Assertion
                <select
                  value={fact?.id || ""}
                  onChange={(e) => setActive(e.target.value)}
                >
                  {incident.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.al} · {f.kind} · {f.bl}
                    </option>
                  ))}
                </select>
              </label>
              {source && fact && (
                <>
                  <p>
                    {fact.confirmed ? "Verified" : fact.confidence} ·{" "}
                    {source.document_name} · Page {source.page}
                  </p>
                  <blockquote>{fact.quote || source.excerpt}</blockquote>
                  <small>
                    Revision {source.version_id} · Offset {source.start_offset}
                  </small>
                  <p>
                    <Link
                      className="ax-text-link"
                      href={
                        "/workspace/documents?doc=" +
                        encodeURIComponent(source.document_id) +
                        "&version=" +
                        encodeURIComponent(source.version_id)
                      }
                    >
                      Open source version →
                    </Link>
                  </p>
                  {fact.uncertain && (
                    <p>
                      <button
                        disabled={saving}
                        className="ax-btn"
                        onClick={() => review("accepted")}
                      >
                        Verify
                      </button>{" "}
                      <button
                        disabled={saving}
                        className="ax-btn"
                        onClick={() => review("rejected")}
                      >
                        Reject
                      </button>
                    </p>
                  )}
                </>
              )}
            </aside>
          </div>
        ))}
    </section>
  );
}
