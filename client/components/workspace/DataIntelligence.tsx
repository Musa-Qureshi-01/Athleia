"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Search } from "lucide-react";
import { useConsole } from "./ConsoleContext";
import { PageTitle, State } from "./ConsoleUI";
import { ConsoleRequestError, message } from "@/lib/api";
import {
  kinds, metadataAccess, metadataCall, metadataHref, metadataSections, metadataVisible,
  type Kind, type MetadataConnection, type MetadataLineage, type MetadataList,
  type MetadataQuality, type MetadataRecord, type MetadataSection,
} from "@/lib/data-intelligence";
import {
  previewDirectorySearch, previewLineageFor, previewQualityFor, previewRecord,
} from "@/lib/data-intelligence-preview";

const catalogKinds: Kind[] = ["table", "database", "databaseSchema", "pipeline", "dashboard"];
const pageKinds: Partial<Record<MetadataSection, Kind[]>> = {
  catalog: catalogKinds, lineage: ["table", "pipeline", "dashboard"], quality: ["table"],
  glossary: ["glossaryTerm"], governance: ["table", "classification", "policy"],
};
const descriptions = {
  overview: "Connect to your organization’s OpenMetadata instance and manage your access.",
  catalog: "Discover datasets, pipelines and dashboards and inspect their metadata.",
  lineage: "Trace dependencies and inspect recorded column mappings.",
  quality: "Review the latest available profiles and validation results.",
  glossary: "Find organizational terminology and related business definitions.",
  governance: "Inspect ownership, classifications and recorded governance policies.",
};

function date(value?: number) {
  return value ? new Date(value).toLocaleString() : "—";
}

function metadataError(error: unknown) {
  if (error instanceof ConsoleRequestError && error.status === 409)
    return "Connect your OpenMetadata account from Data Intelligence Overview.";
  if (error instanceof ConsoleRequestError && error.status === 403)
    return "Your OpenMetadata access is unavailable. Check your role or reconnect from Overview.";
  return message(error);
}

function ConnectionSettings({ preview }: { preview?: boolean }) {
  const { identity } = useConsole();
  const [state, setState] = useState<MetadataConnection | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [revision, reload] = useState(0);

  useEffect(() => {
    if (preview) return;
    const abort = new AbortController();
    metadataCall<MetadataConnection>("connection", "GET", undefined, abort.signal)
      .then(setState)
      .catch((e) => { if (!abort.signal.aborted) setError(metadataError(e)); });
    return () => abort.abort();
  }, [revision, preview]);

  if (preview) {
    return (
      <section className="ax-panel ax-metadata-settings">
        <h2>Connection settings (Evaluation showcase)</h2>
        <dl className="ax-metadata-facts">
          <div><dt>Workspace connection</dt><dd>Evaluation preview (UI only)</dd></div>
          <div><dt>Your access</dt><dd>Blocked in Evaluation</dd></div>
        </dl>
        <p>
          OpenMetadata is shown in read-only demonstration mode. Live instance registration,
          credential storage, and metadata queries remain blocked on the backend for Evaluation
          accounts and require an authorized Organization workspace.
        </p>
        <button type="button" className="ax-btn primary" disabled>
          Connect account (Organization required)
        </button>
      </section>
    );
  }

  async function perform(path: string, method: string, body?: { token: string }) {
    setPending(true);
    setError("");
    setStatus("");
    try {
      await metadataCall(path, method, body);
      setDraft("");
      setStatus(method === "DELETE" ? "Access disconnected." : "Connection saved.");
      reload((revision) => revision + 1);
    } catch (error) {
      setError(metadataError(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="ax-panel ax-metadata-settings">
      <h2>Connection settings</h2>
      {!state && !error && <p role="status">Checking connection…</p>}
      {state && (
        <>
          <dl className="ax-metadata-facts">
            <div><dt>Workspace connection</dt><dd>{state.registered ? "Registered" : "Awaiting registration"}</dd></div>
            <div><dt>Your access</dt><dd>{state.credentialStored ? "Credential saved" : "Credential required"}</dd></div>
          </dl>
          {!state.runtimeConfigured && <p>The Data Intelligence runtime is offline.</p>}
          {!state.registered && state.runtimeConfigured && (
            identity.admin ? (
              <button type="button" className="ax-btn primary" disabled={pending} onClick={() => void perform("connection", "POST")}>
                Register assigned OpenMetadata instance
              </button>
            ) : <p>Ask your organization administrator to register OpenMetadata.</p>
          )}
          {state.registered && state.runtimeConfigured && (
            <form onSubmit={(event) => { event.preventDefault(); void perform("credential", "PUT", { token: draft }); }}>
              <label htmlFor="ax-metadata-token">OpenMetadata access token</label>
              <p>Use a non-admin OpenMetadata account with the same email as your Axios work account.</p>
              <input id="ax-metadata-token" type="password" autoComplete="off" required minLength={20}
                maxLength={7000} value={draft} onChange={(event) => setDraft(event.target.value)} />
              <button className="ax-btn primary" disabled={pending || draft.length < 20}>
                {state.credentialStored ? "Replace credential" : "Connect account"}
              </button>
              {state.credentialStored && <button type="button" className="ax-btn" disabled={pending}
                onClick={() => void perform("credential", "DELETE")}>Disconnect account</button>}
            </form>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
    </section>
  );
}

function Inspector({ item }: { item: MetadataRecord }) {
  const owners = item.owners.map((owner) => owner.displayName || owner.name).filter(Boolean);
  const tags = item.tags.map((tag) => tag.tagFQN || tag.name).filter(Boolean);
  return (
    <section className="ax-panel" aria-label="Resource inspector">
      <h2>{item.displayName || item.name}</h2>
      <p className="ax-metadata-id">{item.fullyQualifiedName}</p>
      {item.description && <p className="ax-metadata-description">{item.description}</p>}
      <dl className="ax-metadata-facts">
        <div><dt>Owners</dt><dd>{owners.join(", ") || "—"}</dd></div>
        <div><dt>Classifications</dt><dd>{tags.join(", ") || "—"}</dd></div>
        {item.entityStatus && <div><dt>Publication status</dt><dd>{item.entityStatus}</dd></div>}
        <div><dt>Metadata updated</dt><dd>{date(item.updatedAt)}</dd></div>
      </dl>
      {item.synonyms?.length ? <p>Synonyms · {item.synonyms.join(", ")}</p> : null}
      {item.relatedTerms.length > 0 && (
        <div className="ax-metadata-related"><h3>Related terms</h3>
          {item.relatedTerms.map((row) => row.id && (
            <Link key={row.id} href={`${metadataHref("glossary")}?kind=glossaryTerm&asset=${row.id}`}>{row.displayName || row.name}</Link>
          ))}
        </div>
      )}
      {item.assets?.length ? <p>Canonical assets · {item.assets.map((asset) => asset.asset_key).join(", ")}</p> : null}
      {item.rules.length > 0 && <ul>{item.rules.map((rule) => <li key={rule.name}>{rule.name} · {rule.effect}</li>)}</ul>}
      {item.columns.length > 0 && (
        <div className="ax-table-wrap">
          <table className="ax-table">
            <caption>Schema</caption>
            <thead><tr><th>Column</th><th>Type</th><th>Description</th></tr></thead>
            <tbody>{item.columns.map((column) => (
              <tr key={column.name}><td>{column.name}</td><td>{column.dataTypeDisplay || column.dataType}</td><td>{column.description || "—"}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <div className="ax-metadata-related">
        {item.kind === "table" && <Link href={`${metadataHref("quality")}?kind=table&asset=${item.id}`}>View quality</Link>}
        {(["table", "pipeline", "dashboard"] as Kind[]).includes(item.kind) &&
          <Link href={`${metadataHref("lineage")}?kind=${item.kind}&asset=${item.id}`}>View lineage</Link>}
        {item.kind === "table" && <Link href={`/workspace/assistant?metadata=${item.id}`}>Ask Axios about this table</Link>}
      </div>
    </section>
  );
}

function Lineage({ record, data, select }: {
  record: MetadataRecord; data: MetadataLineage; select: (id: string) => void;
}) {
  const nodes = new Map(data.nodes.map((node) => [node.id, node]));
  const [selectedEdge, setSelectedEdge] = useState(0);
  const edge = data.edges[selectedEdge];
  const open = (id: string) => {
    const node = nodes.get(id);
    if (node?.kind === record.kind) select(id);
  };
  const name = (id: string) => nodes.get(id)?.displayName || nodes.get(id)?.name || "Resource";
  const list = (direction: "upstreamEdges" | "downstreamEdges") => {
    const links = [...new Set(data.edges.filter((entry) => entry.direction === direction)
      .map((entry) => direction === "upstreamEdges" ? entry.fromEntity : entry.toEntity))].filter((id) => id !== record.id);
    return links.length ? links.map((id) => nodes.get(id)?.kind === record.kind ? (
      <button key={id} className="ax-btn" onClick={() => open(id)}>{name(id)}</button>
    ) : <Link key={id} href={`${metadataHref("catalog")}?kind=${nodes.get(id)?.kind}&asset=${id}`}>{name(id)}</Link>)
      : <span>None returned</span>;
  };
  return (
    <section className="ax-panel">
      <h2>Dependency graph</h2>
      <div className="ax-metadata-graph">
        <div><h3>Upstream</h3>{list("upstreamEdges")}</div>
        <ArrowRight size={18} aria-hidden="true" />
        <div><h3>Selected resource</h3><strong>{record.displayName || record.name}</strong></div>
        <ArrowRight size={18} aria-hidden="true" />
        <div><h3>Downstream</h3>{list("downstreamEdges")}</div>
      </div>
      {data.truncated && <p>More dependencies exist. Select a related resource to continue exploring.</p>}
      {data.edges.length > 0 && (
        <><label htmlFor="metadata-edge">Inspect relationship</label>
          <select id="metadata-edge" value={selectedEdge} onChange={(event) => setSelectedEdge(Number(event.target.value))}>
            {data.edges.map((entry, index) => <option key={index} value={index}>{name(entry.fromEntity)} → {name(entry.toEntity)}</option>)}
          </select>
          {edge?.columns.length ? <ul>{edge.columns.map((column, index) => (
            <li key={index}>{column.fromColumns?.join(", ")} → {column.toColumn}</li>
          ))}</ul> : <p>No recorded column mappings for this relationship.</p>}
        </>
      )}
    </section>
  );
}

function Quality({ data }: { data: MetadataQuality }) {
  const [filter, setFilter] = useState("");
  const status = (test: MetadataQuality["tests"][number]) => test.latest.testCaseStatus || test.testCaseStatus || "—";
  const visible = data.tests.filter((test) => !filter || status(test) === filter);
  return (
    <section className="ax-panel">
      <h2>Quality results</h2>
      <dl className="ax-metadata-facts">
        <div><dt>Last profiled</dt><dd>{date(data.profile.timestamp)}</dd></div>
        <div><dt>Rows</dt><dd>{data.profile.rowCount?.toLocaleString() ?? "—"}</dd></div>
        <div><dt>Columns</dt><dd>{data.profile.columnCount?.toLocaleString() ?? "—"}</dd></div>
      </dl>
      {data.tests.length > 0 && (
        <label>Filter validation results
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="">All results</option>
            {[...new Set(data.tests.map(status))].sort().map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
      )}
      {visible.length ? (
        <div className="ax-table-wrap"><table className="ax-table">
          <thead><tr><th>Check</th><th>Latest result</th><th>Run time</th></tr></thead>
          <tbody>{visible.map((test) => (
            <tr key={test.id}><td>{test.name}</td><td>{status(test)}</td><td>{date(test.latest.timestamp)}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <p>{filter ? "No checks match this result." : "OpenMetadata has no test cases for this table."}</p>}
    </section>
  );
}

function Directory({ section, initialKind, initialAsset, preview }: {
  section: MetadataSection; initialKind?: string; initialAsset?: string; preview?: boolean;
}) {
  const availableKinds = pageKinds[section] ?? catalogKinds;
  const [kind, setKind] = useState<Kind>(availableKinds.find((value) => value === initialKind) ?? availableKinds[0]);
  const [selected, setSelected] = useState(initialAsset ?? "");
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [depth, setDepth] = useState(1);
  const [list, setList] = useState<MetadataList | null>(null);
  const [record, setRecord] = useState<MetadataRecord | null>(null);
  const [lineage, setLineage] = useState<MetadataLineage | null>(null);
  const [quality, setQuality] = useState<MetadataQuality | null>(null);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [revision, retry] = useState(0);

  useEffect(() => {
    if (preview) {
      const result = previewDirectorySearch(kind, query);
      setList(result);
      setError("");
      if (!selected && result.items.length > 0) {
        setSelected(result.items[0].id);
      }
      return;
    }
    const abort = new AbortController();
    metadataCall<MetadataList>("read", "POST", { operation: "search", query, kind, offset }, abort.signal)
      .then((result) => { if (!abort.signal.aborted) { setList(result); setError(""); } })
      .catch((e) => { if (!abort.signal.aborted) setError(metadataError(e)); });
    return () => abort.abort();
  }, [query, kind, offset, revision, preview, selected]);
  useEffect(() => {
    if (!selected) return;
    if (preview) {
      const rec = previewRecord(selected);
      if (rec) {
        setRecord(rec);
        setLineage(section === "lineage" ? previewLineageFor(rec) : null);
        setQuality(section === "quality" ? previewQualityFor(rec) : null);
        setDetailError("");
      }
      return;
    }
    const abort = new AbortController();
    const read = <T,>(operation: string) =>
      metadataCall<T>("read", "POST", { operation, kind, id: selected, depth }, abort.signal);
    const outcome = section === "quality"
      ? read<MetadataQuality & { resource: MetadataRecord }>("quality").then((result) => ({ record: result.resource, quality: result, lineage: null }))
      : section === "lineage"
        ? read<MetadataLineage & { resource: MetadataRecord }>("lineage").then((result) => ({ record: result.resource, lineage: result, quality: null }))
        : read<MetadataRecord>("entity").then((result) => ({ record: result, quality: null, lineage: null }));
    outcome.then((result) => {
      if (abort.signal.aborted) return;
      setRecord(result.record);
      setQuality(result.quality);
      setLineage(result.lineage);
      setDetailError("");
    }).catch((e) => { if (!abort.signal.aborted) setDetailError(metadataError(e)); });
    return () => abort.abort();
  }, [kind, selected, section, depth, revision, preview]);

  function search(event: FormEvent) {
    event.preventDefault();
    setList(null);
    setError("");
    setOffset(0);
    setQuery(term.trim());
    retry((value) => value + 1);
  }
  function select(id: string) {
    if (id === selected) return;
    setRecord(null);
    setDetailError("");
    setSelected(id);
  }

  return (
    <>
      <form className="ax-panel ax-metadata-search" onSubmit={search}>
        <label>Search {kinds[kind].toLowerCase()}<input value={term} maxLength={160}
          onChange={(event) => setTerm(event.target.value)} placeholder="Name or qualified name" /></label>
        {availableKinds.length > 1 && (
          <label>Resource type<select value={kind} onChange={(event) => {
            select(""); setList(null); setOffset(0); setError(""); setKind(event.target.value as Kind);
          }}>{availableKinds.map((type) => <option key={type} value={type}>{kinds[type]}</option>)}</select></label>
        )}
        {section === "lineage" && (
          <label>Traversal depth<select value={depth} onChange={(event) => {
            setLineage(null); setDetailError(""); setDepth(Number(event.target.value));
          }}>
            <option value={1}>One level</option><option value={2}>Two levels</option>
          </select></label>
        )}
        <button className="ax-btn primary"><Search size={16} /> Search</button>
      </form>
      {error ? <State title="Catalog unavailable">{error} <Link href={metadataHref("overview")}>Connection settings</Link></State> :
        !list ? <p role="status">Loading metadata…</p> :
          list.items.length === 0 ? <State title="No accessible matches">Try another name or resource type.</State> :
            <div className="ax-table-wrap"><table className="ax-table">
              <thead><tr><th>Resource</th><th>Owner</th><th>Updated</th></tr></thead>
              <tbody>{list.items.map((item) => (
                <tr key={item.id} aria-selected={selected === item.id}>
                  <td><button type="button" className="ax-btn" onClick={() => select(item.id)}>{item.displayName || item.name}</button>
                    <small className="ax-metadata-id">{item.fullyQualifiedName}</small></td>
                  <td>{item.owners.map((owner) => owner.displayName || owner.name).filter(Boolean).join(", ") || "—"}</td>
                  <td>{date(item.updatedAt)}</td>
                </tr>
              ))}</tbody>
            </table></div>}
      {list && (offset > 0 || list.nextOffset !== null) && (
        <div className="ax-metadata-related">
          <button type="button" className="ax-btn" disabled={offset === 0} onClick={() => { setList(null); setOffset(Math.max(0, offset - 12)); }}>Previous</button>
          <button type="button" className="ax-btn" disabled={list.nextOffset === null} onClick={() => {
            const next = list.nextOffset; if (next !== null) { setList(null); setOffset(next); }
          }}>Next</button>
        </div>
      )}
      {detailError && <State title="Inspector unavailable">{detailError}</State>}
      {!record && selected && !detailError && <p role="status">Loading resource…</p>}
      {record && <Inspector item={record} />}
      {record && lineage && section === "lineage" && <Lineage key={selected + depth} data={lineage} record={record} select={select} />}
      {record && quality && section === "quality" && <Quality key={record.id} data={quality} />}
    </>
  );
}

export function DataIntelligence({ section, initialKind, initialAsset }: {
  section: MetadataSection; initialKind?: string; initialAsset?: string;
}) {
  const { identity } = useConsole();
  if (!metadataVisible(identity)) return (
    <section className="ax-page"><PageTitle title="Access restricted" description="Data Intelligence requires an authorized organizational account." /></section>
  );
  const preview = !metadataAccess(identity);
  const title = metadataSections.find(([slug]) => slug === section)?.[1];
  return (
    <section className="ax-page ax-metadata">
      <PageTitle
        title={section === "overview" ? "Data Intelligence" : title}
        description={preview ? `${descriptions[section]} (Evaluation UI showcase — backend blocked)` : descriptions[section]}
      />
      {section === "overview" ? <ConnectionSettings key={identity.scope} preview={preview} /> :
        <Directory key={`${identity.scope}:${section}:${initialKind}:${initialAsset}`} section={section}
          initialKind={initialKind} initialAsset={initialAsset} preview={preview} />}
    </section>
  );
}
