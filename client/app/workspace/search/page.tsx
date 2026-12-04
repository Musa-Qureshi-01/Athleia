"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { SelectMenu } from "@/components/workspace/SelectMenu";
import {
  PageTitle,
  AppRow,
  State,
  resources,
} from "@/components/workspace/ConsoleUI";
import { localProviders, rankProviders } from "@/lib/console-search";
import { gatewayNotice, passages, message } from "@/lib/console-api";
import { scopedGateway, entryById } from "@/lib/console-registry";
import { evaluationQuery, setEvaluationQuery } from "@/lib/evaluation";
import {
  executeSearch,
  type SearchResponseData,
  type RetrievalResultItem,
  type SearchRequestPayload,
} from "@/lib/api";
function sourceLocation(section: string, page: number) {
  return section && section.toLowerCase() !== "page " + page
    ? section + " · p. " + page
    : "Page " + page;
}
function Results({
  query: initialQuery,
  initialPassage,
}: {
  query: string;
  initialPassage: string | null;
}) {
  const { identity, available } = useConsole();
  const [localQuery, setLocalQuery] = useState(initialQuery);
  const query = identity.local ? localQuery : initialQuery;
  const [input, setInput] = useState(initialQuery);
  const [type, setType] =
    useState<NonNullable<SearchRequestPayload["search_type"]>>("HYBRID");
  const [section, setSection] = useState("All");
  const [format, setFormat] = useState("");
  const [page, setPage] = useState("");
  const [within, setWithin] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [sort, setSort] = useState("Relevance");
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{
    items: RetrievalResultItem[];
    details?: SearchResponseData;
    error?: string;
  } | null>(null);
  const [selected, setSelected] = useState(initialPassage);
  useEffect(() => {
    if (!query) return;
    const c = new AbortController();
    const pending = identity.local
      ? passages(identity, query, c.signal, type).then((items) => ({ items }))
      : executeSearch(
          {
            query,
            search_type: type,
            top_k: 20,
            filters: {
              format: format || undefined,
              page: page ? Number(page) : undefined,
              document_id: within?.id,
            },
          },
          c.signal,
        ).then((details) => ({ items: details.results, details }));
    pending
      .then((response) => {
        if (!c.signal.aborted) setResult(response);
      })
      .catch((e) => {
        if (!c.signal.aborted) setResult({ items: [], error: message(e) });
      });
    return () => c.abort();
  }, [identity, query, type, attempt, format, page, within]);
  const docs = resources(identity);
  const local = query
    ? rankProviders(query, localProviders(available, identity, docs)).filter(
        (h) => section === "All" || h.group === section,
      )
    : [];
  const rows = (result?.items ?? []).slice();
  if (sort === "Source name")
    rows.sort((a, b) => a.document_name.localeCompare(b.document_name));
  const current = rows.find((r) => r.chunk_id === selected) ?? rows[0];
  const showPassages =
    section === "All" ||
    section === "Passages" ||
    (section === "Documents" && !result?.details);
  return (
    <div className="ax-page">
      <PageTitle description="Search source passages, inspect their context, or find an application." />
      <form
        className="ax-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          if (identity.local) {
            setEvaluationQuery("search", input.trim());
            setLocalQuery(input.trim());
            setSelected(null);
            setResult(null);
            retry((value) => value + 1);
            return;
          }
          const u = new URL(location.href);
          u.searchParams.set("q", input.trim());
          u.searchParams.delete("passage");
          window.history.pushState(null, "", u);
        }}
      >
        <label className="ax-field">
          <Search size={17} />
          <input
            aria-label="Search query"
            placeholder="Enter a term, document name or question"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        <button className="ax-btn primary" disabled={!input.trim()}>
          Search
        </button>
      </form>
      <div className="ax-toolbar">
        <div className="ax-pill-group" role="group" aria-label="Result type">
          {[
            "All",
            "Passages",
            ...(identity.local ? [] : ["Documents"]),
            ...localProviders(available, identity, docs).map((p) => p.group),
          ].map((s) => (
            <button
              key={s}
              type="button"
              className="ax-pill"
              aria-pressed={section === s}
              onClick={() => setSection(s)}
            >
              {s}
            </button>
          ))}
        </div>
        {!identity.local && scopedGateway && (
          <div className="ax-pill-group" role="group" aria-label="Retrieval method">
            {Object.entries({
              HYBRID: "Hybrid",
              DENSE: "Semantic",
              SPARSE: "Keyword",
              EXACT: "Exact",
            }).map(([t, label]) => (
              <button
                key={t}
                type="button"
                className="ax-pill"
                aria-pressed={type === t}
                onClick={() => {
                  setResult(null);
                  setType(t as typeof type);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="ax-pill-group" role="group" aria-label="Sort passages">
          {["Relevance", "Source name"].map((s) => (
            <button
              key={s}
              type="button"
              className="ax-pill"
              aria-pressed={sort === s}
              onClick={() => setSort(s)}
            >
              {s}
            </button>
          ))}
        </div>
        {!identity.local && (
          <>
            <SelectMenu
              ariaLabel="File format"
              minWidth={140}
              value={format}
              options={[
                { value: "", label: "All formats" },
                ...["pdf","docx","pptx","xlsx","csv","txt","md","html","png","jpg","jpeg"].map((f) => ({
                  value: f,
                  label: f.toUpperCase(),
                })),
              ]}
              onChange={(val) => {
                setFormat(val);
                setResult(null);
              }}
            />
            <input
              className="ax-search-page-filter"
              aria-label="Page number"
              type="number"
              min="1"
              max="10000"
              placeholder="Any page"
              value={page}
              onChange={(e) => {
                if (e.target.validity.valid) {
                  setPage(e.target.value);
                  setResult(null);
                }
              }}
            />
            {within && (
              <button
                className="ax-btn"
                onClick={() => {
                  setWithin(null);
                  setResult(null);
                }}
              >
                Clear source filter · {within.name}
              </button>
            )}
          </>
        )}
      </div>
      {(identity.local || !scopedGateway) && (
        <p className="ax-caption">
          {identity.local
            ? "Evaluation preview · Keyword matches from sample documents and local text files."
            : gatewayNotice}
        </p>
      )}
      {!query ? (
        <State title="Search your workspace">
          Enter a term to find applications and relevant source passages.
        </State>
      ) : (
        <>
          {type === "DENSE" &&
            result?.details?.trace?.embedding_model === "axios-hash-v1" && (
              <p className="ax-caption">
                This workspace uses the legacy hash embedding index.
              </p>
            )}
          {result?.details?.trace?.degraded.length ? (
            <p role="status" className="ax-caption">
              Some ranking features are unavailable. Showing available matches.
            </p>
          ) : null}
          {result?.details?.status === "ambiguous" && (
            <p className="ax-caption">
              Several sources match this term. Choose a document or narrow the
              filters.
            </p>
          )}
          {(section === "All" || section === "Documents") &&
            result?.details && (
              <>
                <h2 className="ax-subhead">Matching documents</h2>
                <div className="ax-search-documents">
                  {result.details.documents?.length ? (
                    result.details.documents.map((d) => (
                      <button
                        key={d.document_id}
                        className="ax-result-record"
                        onClick={() => {
                          setWithin({ id: d.document_id, name: d.title });
                          setSection("Passages");
                          setResult(null);
                        }}
                      >
                        <strong>{d.title}</strong>
                        <small>
                          {d.passages} matching{" "}
                          {d.passages === 1 ? "passage" : "passages"}
                        </small>
                      </button>
                    ))
                  ) : (
                    <p>No matching documents.</p>
                  )}
                </div>
              </>
            )}
          {showPassages && (
            <>
              <h2 className="ax-subhead">Source passages</h2>
              {!result ? (
                <State title="Searching…" />
              ) : result.error ? (
                <State title="Resource retrieval unavailable">
                  {result.error}{" "}
                  <button
                    className="ax-text-link"
                    onClick={() => {
                      setResult(null);
                      retry(attempt + 1);
                    }}
                  >
                    Retry
                  </button>
                </State>
              ) : rows.length ? (
                <div className="ax-split">
                  <div className="ax-list">
                    {rows.map((r) => (
                      <button
                        key={r.chunk_id}
                        className="ax-result-record"
                        aria-pressed={current?.chunk_id === r.chunk_id}
                        onClick={() => setSelected(r.chunk_id)}
                      >
                        <strong>{r.document_name}</strong>
                        <small>
                          {sourceLocation(r.section_path, r.page_number)}
                        </small>
                        <p>{r.content.slice(0, 145)}</p>
                      </button>
                    ))}
                  </div>
                  {current && (
                    <aside className="ax-panel">
                      <h2>Source preview</h2>
                      <h3>{current.document_name}</h3>
                      <p>
                        {sourceLocation(
                          current.section_path,
                          current.page_number,
                        )}
                      </p>
                      <blockquote>{current.content}</blockquote>
                      {current.version_number && (
                        <p className="ax-caption">
                          Version {current.version_number} · Characters{" "}
                          {current.start_offset}–{current.end_offset}
                        </p>
                      )}
                      {current.provenance?.length ? (
                        <p className="ax-caption">
                          Matched by{" "}
                          {Array.from(
                            new Set(
                              current.provenance.map((p) =>
                                p.channel.toLowerCase(),
                              ),
                            ),
                          ).join(" and ")}
                        </p>
                      ) : null}
                      {current.context?.length ? (
                        <details>
                          <summary>Surrounding context</summary>
                          {current.context.map((c) => (
                            <p key={c.chunk_id}>
                              <small>
                                {sourceLocation(c.section_path, c.page_number)}
                              </small>
                              <br />
                              {c.content}
                            </p>
                          ))}
                        </details>
                      ) : null}
                      {current.document_id && (
                        <Link
                          className="ax-text-link"
                          href={
                            entryById.documents.href +
                            "?doc=" +
                            encodeURIComponent(current.document_id) +
                            "&version=" +
                            encodeURIComponent(current.version_id || "")
                          }
                        >
                          Open source version →
                        </Link>
                      )}
                      {docs
                        .filter(
                          (d) =>
                            identity.local && d.title === current.document_name,
                        )
                        .map((d) => (
                          <Link
                            key={d.id}
                            className="ax-text-link"
                            href={d.href}
                          >
                            Inspect document →
                          </Link>
                        ))}
                    </aside>
                  )}
                </div>
              ) : (
                <State title="No matching passages">
                  Try a document name or a different term.
                </State>
              )}
            </>
          )}
          {section !== "Passages" &&
            section !== "Documents" &&
            (local.length > 0 || section !== "All") && (
              <>
                <h2 className="ax-subhead">Platform results</h2>
                <div className="ax-list">
                  {local.length ? (
                    local.map((h) => (
                      <AppRow
                        entry={h.entry}
                        key={h.entry.id}
                        meta={h.group + " · " + h.entry.description}
                      />
                    ))
                  ) : (
                    <p className="ax-empty">No matching destinations.</p>
                  )}
                </div>
              </>
            )}
          <Link
            className="ax-btn"
            style={{ marginTop: 16 }}
            href={identity.local ? entryById.assistant.href : entryById.assistant.href + "?q=" + encodeURIComponent(query)}
            onClick={() => { if (identity.local) setEvaluationQuery("assistant", query); }}
          >
            Ask Axios about this query →
          </Link>
        </>
      )}
    </div>
  );
}
function SearchView() {
  const params = useSearchParams();
  const { identity } = useConsole();
  return (
    <Results
      key={[
        params.toString(),
        identity.subject,
        identity.workspace,
        identity.scope,
      ].join(":")}
      query={params.get("q") || params.get("query") || (identity.local ? evaluationQuery("search") : "")}
      initialPassage={params.get("passage")}
    />
  );
}
export default function SearchPage() {
  return (
    <Suspense>
      <SearchView />
    </Suspense>
  );
}
