"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { consoleRequest, message } from "@/lib/api";
import { identityHeaders } from "@/lib/foundation";
import { useConsole } from "./ConsoleContext";
import { PageTitle, State } from "./ConsoleUI";
import { Metadata, RecordBrowser } from "./RecordBrowser";
import { SelectMenu } from "./SelectMenu";

type DocumentRow = {
  id: string;
  name: string;
  state: string;
  size: number;
  creator: string;
  visibility: string;
  active_version: string | null;
};
type Revision = {
  id: string;
  ordinal: number;
  filename: string;
  state: string;
  job_id: string | null;
  job_state: string | null;
  stage: string;
  error_code: string | null;
  attempts: number;
  has_preview: boolean;
};
type ElementRow = {
  generation: string;
  source_ref: number;
  has_image: boolean;
  element: {
    kind: string;
    text: string;
    page: number;
    section: string;
    grid?: string[][];
  };
};
const formats = ".pdf,.docx,.pptx,.xlsx,.csv,.txt,.md,.html,.png,.jpg,.jpeg";
const gateway = process.env.NEXT_PUBLIC_GATEWAY_URL || "http://localhost:8000";

function uploadBytes(
  version: string,
  file: File,
  onProgress: (percentage: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const token = localStorage.getItem("axios_token");
    if (!token) {
      reject(Error("Sign in to upload."));
      return;
    }
    const request = new XMLHttpRequest();
    request.open(
      "PUT",
      gateway + "/api/v1/ingest/uploads/" + version + "/content",
    );
    request.withCredentials = true;
    request.timeout = 120000;
    identityHeaders(token).forEach((value, key) =>
      request.setRequestHeader(key, value),
    );
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.upload.onprogress = (e) => {
      if (e.lengthComputable)
        onProgress(Math.floor((100 * e.loaded) / e.total));
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve();
        return;
      }
      let reason = "Upload failed (" + request.status + ").";
      try {
        const detail = JSON.parse(request.responseText).detail;
        if (typeof detail === "string") reason = detail;
      } catch {}
      reject(Error(reason));
    };
    request.onerror = request.ontimeout = () =>
      reject(Error("Upload connection unavailable."));
    request.send(file);
  });
}

function SourceFigure({
  version,
  index,
  generation,
}: {
  version: string;
  index: number;
  generation: string;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const ctrl = new AbortController();
    let objectUrl = "";
    async function read() {
      try {
        const token = localStorage.getItem("axios_token");
        if (!token) throw Error("Sign in to preview.");
        const r = await fetch(
          gateway +
            "/api/v1/ingest/versions/" +
            version +
            "/figure/" +
            index +
            "?generation=" +
            generation,
          {
            headers: identityHeaders(token),
            credentials: "include",
            cache: "no-store",
            signal: ctrl.signal,
          },
        );
        if (!r.ok) throw Error("Figure unavailable.");
        const blob = await r.blob();
        if (!ctrl.signal.aborted) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      } catch (e) {
        if (!ctrl.signal.aborted) setError(message(e));
      }
    }
    void read();
    return () => {
      ctrl.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [version, index, generation]);
  return url ? (
    // Authenticated figure bytes live in a browser-local blob URL.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt="Extracted source figure"
      style={{ maxWidth: "100%", height: "auto" }}
    />
  ) : (
    <small>{error || "Loading figure…"}</small>
  );
}
type Collection = { id: string; name: string };
type Access = { principal_id: string | null; org_role: string | null };
const api = <T,>(path: string, init?: RequestInit) =>
  consoleRequest<T>("ingest/" + path, init);
const json = (method: string, value: unknown) => ({
  method,
  body: JSON.stringify(value),
});

function Inspector({
  doc,
  refresh,
  replace,
}: {
  doc: DocumentRow;
  refresh: () => void;
  replace: (file: File, doc: string) => Promise<void>;
}) {
  const { identity } = useConsole();
  const citedVersion = useSearchParams().get("version");
  const owner =
    identity.subject === doc.creator &&
    identity.permissions.includes("documents.upload");
  const [versions, setVersions] = useState<Revision[]>([]);
  const [access, setAccess] = useState<Access[]>([]);
  const [elements, setElements] = useState<ElementRow[]>([]);
  const [previewVersion, setPreviewVersion] = useState("");
  const [nextBlock, setNextBlock] = useState<number | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const previewRequest = useRef(0);
  const [preview, setPreview] = useState("");
  const [notice, setNotice] = useState("");
  const [principal, setPrincipal] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const detail = await api<{ versions: Revision[] }>(
          "documents/" + doc.id,
          { signal: abort.signal },
        );
        setVersions(detail.versions);
        if (
          detail.versions.some(
            (v) => v.job_state === "pending" || v.job_state === "running",
          )
        )
          timer = setTimeout(read, 2500);
        if (owner && !identity.evaluation)
          setAccess(
            await api<Access[]>("documents/" + doc.id + "/access", {
              signal: abort.signal,
            }),
          );
      } catch (e) {
        if (!abort.signal.aborted) {
          previewRequest.current++;
          setNextBlock(null);
          setElements([]);
          setPreview("");
          setLoadingPreview(false);
          setVersions([]);
          setAccess([]);
          setNotice(message(e));
        }
      }
    }
    void read();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [doc.id, doc.state, identity.evaluation, owner, revision]);
  async function action(fn: () => Promise<unknown>) {
    try {
      setNotice("");
      await fn();
      previewRequest.current++;
      setNextBlock(null);
      setElements([]);
      setPreview("");
      setLoadingPreview(false);
      setRevision((n) => n + 1);
      refresh();
    } catch (e) {
      setNotice(message(e));
    }
  }
  async function readPreview(version: string, offset = 0) {
    const request = ++previewRequest.current;
    setLoadingPreview(true);
    try {
      const blocks = await api<ElementRow[]>(
        "versions/" +
          version +
          "/structure?limit=20&offset=" +
          offset +
          (offset && elements.length
            ? "&generation=" + elements[0].generation
            : ""),
      );
      if (request !== previewRequest.current) return;
      setPreviewVersion(version);
      setNextBlock(blocks.length === 20 ? offset + 20 : null);
      setElements((current) => (offset ? [...current, ...blocks] : blocks));
      setPreview("");
      if (!offset && !blocks.length) {
        const rows = await api<{ content: string }[]>(
          "versions/" + version + "/preview",
        );
        if (request === previewRequest.current)
          setPreview(rows.map((r) => r.content).join("\n\n"));
      }
    } catch (e) {
      if (request === previewRequest.current) {
        setElements([]);
        setPreview("");
        setNextBlock(null);
        setNotice(message(e));
      }
    } finally {
      if (request === previewRequest.current) setLoadingPreview(false);
    }
  }
  async function download(v: Revision) {
    try {
      const token = localStorage.getItem("axios_token");
      if (!token) throw Error("Sign in to download.");
      const r = await fetch(
        (process.env.NEXT_PUBLIC_GATEWAY_URL || "http://localhost:8000") +
          "/api/v1/ingest/versions/" +
          v.id +
          "/download",
        {
          headers: identityHeaders(token),
          credentials: "include",
          cache: "no-store",
        },
      );
      if (!r.ok) throw Error("Download unavailable (" + r.status + ").");
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = v.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setNotice(message(e));
    }
  }
  return (
    <>
      <h2>{doc.name}</h2>
      <Metadata
        fields={[
          ["Visibility", doc.visibility],
          ["Processing", doc.state],
          ["Original size", doc.size.toLocaleString() + " bytes"],
        ]}
      />
      <h3>Version history</h3>
      {versions.map((v) => (
        <section key={v.id}>
          <strong>Version {v.ordinal}</strong> · {v.state}
          {v.id === citedVersion ? " · Cited version" : ""}
          {v.id === doc.active_version ? " · Searchable" : ""}
          {v.job_state && (
            <p>
              {v.job_state === "running" ? v.stage : v.job_state}
              {v.attempts > 0 ? " · Attempt " + v.attempts : ""}
              {v.error_code ? " · " + v.error_code.replaceAll("_", " ") : ""}
            </p>
          )}
          <div className="ax-toolbar">
            <button
              className="ax-btn"
              onClick={() => void download(v)}
              disabled={v.state === "uploading"}
            >
              Download
            </button>
            {v.has_preview && (
              <button
                className="ax-btn"
                disabled={loadingPreview}
                onClick={() => void readPreview(v.id)}
              >
                Preview
              </button>
            )}
            {owner &&
              v.job_id &&
              ["pending", "running"].includes(v.job_state || "") && (
                <button
                  className="ax-btn"
                  onClick={() =>
                    void action(() =>
                      api("jobs/" + v.job_id + "/cancel", { method: "POST" }),
                    )
                  }
                >
                  Cancel processing
                </button>
              )}
            {owner && v.job_state === "succeeded" && (
              <button
                className="ax-btn"
                onClick={() =>
                  void action(() =>
                    api("versions/" + v.id + "/reprocess", { method: "POST" }),
                  )
                }
              >
                Reprocess
              </button>
            )}
            {owner &&
              v.job_id &&
              ["failed", "cancelled"].includes(v.job_state || "") && (
                <button
                  onClick={() =>
                    void action(() =>
                      api("jobs/" + v.job_id + "/retry", { method: "POST" }),
                    )
                  }
                >
                  Retry indexing
                </button>
              )}
          </div>
        </section>
      ))}
      {elements.map(({ element: e, source_ref, has_image, generation }) => (
        <section key={previewVersion + ":" + generation + ":" + source_ref}>
          <small>
            {e.section} · {e.kind}
            {e.grid ? " · " + e.grid.length + " rows" : ""}
          </small>
          {e.grid ? (
            <div style={{ overflowX: "auto" }}>
              <table className="ax-table">
                <tbody>
                  {e.grid.slice(0, 30).map((row, i) => (
                    <tr key={i}>
                      {row.slice(0, 12).map((cell, j) => (
                        <td key={j}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ whiteSpace: "pre-wrap" }}>{e.text}</p>
          )}
          {has_image && (
            <SourceFigure
              version={previewVersion}
              index={source_ref}
              generation={generation}
            />
          )}
        </section>
      ))}
      {nextBlock !== null && (
        <button
          className="ax-btn"
          disabled={loadingPreview}
          onClick={() => void readPreview(previewVersion, nextBlock)}
        >
          Show more extracted content
        </button>
      )}
      {preview && (
        <blockquote
          style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
        >
          {preview}
        </blockquote>
      )}
      {owner && (
        <>
          <label className="ax-btn">
            Upload new version
            <input
              hidden
              type="file"
              accept={formats}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void replace(f, doc.id);
                e.target.value = "";
              }}
            />
          </label>
          {!identity.evaluation && (
            <>
              <h3>Document access</h3>
              <label>
                Visibility{" "}
                <select
                  value={doc.visibility}
                  onChange={(e) =>
                    void action(() =>
                      api(
                        "documents/" + doc.id,
                        json("PATCH", { visibility: e.target.value }),
                      ),
                    )
                  }
                >
                  <option value="private">Private or explicitly shared</option>
                  <option value="workspace">Workspace members</option>
                  {doc.visibility === "collection" && (
                    <option value="collection">Collection members</option>
                  )}
                </select>
              </label>
              {access.map((g) => (
                <p key={g.principal_id || g.org_role}>
                  {g.principal_id || g.org_role}{" "}
                  <button
                    className="ax-btn"
                    onClick={() =>
                      void action(() =>
                        api(
                          "access",
                          json("PUT", {
                            ...g,
                            document_id: doc.id,
                            enabled: false,
                          }),
                        ),
                      )
                    }
                  >
                    Revoke
                  </button>
                </p>
              ))}
              <form
                className="ax-toolbar"
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(async () => {
                    await api(
                      "access",
                      json("PUT", {
                        document_id: doc.id,
                        principal_id: principal,
                        enabled: true,
                      }),
                    );
                    setPrincipal("");
                  });
                }}
              >
                <input
                  aria-label="Member ID"
                  placeholder="Member ID"
                  value={principal}
                  onChange={(e) => setPrincipal(e.target.value)}
                  required
                />
                <button className="ax-btn">Grant read access</button>
              </form>
            </>
          )}
          <button
            className="ax-btn"
            onClick={() =>
              void action(() =>
                api(
                  "documents/" + doc.id,
                  json("PATCH", { lifecycle: "archived" }),
                ),
              )
            }
          >
            Archive document
          </button>
        </>
      )}
      {notice && <p role="alert">{notice}</p>}
    </>
  );
}

export function LiveLibrary() {
  const { identity } = useConsole();
  const params = useSearchParams();
  const [rows, setRows] = useState<DocumentRow[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collection, setCollection] = useState("");
  const [selected, setSelected] = useState(params.get("doc") || "");
  const [pages, setPages] = useState<string[]>([""]);
  const [hasNext, setHasNext] = useState(false);
  const before = pages[pages.length - 1];
  const deepLink = params.get("doc");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [revision, setRevision] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const filters = new URLSearchParams({ limit: "50" });
        if (collection) filters.set("collection", collection);
        if (before) filters.set("before", before);
        const [docs, groups] = await Promise.all([
          api<DocumentRow[]>("documents?" + filters, { signal: abort.signal }),
          api<Collection[]>("collections", { signal: abort.signal }),
        ]);
        setHasNext(docs.length === 50);
        if (
          deepLink &&
          !before &&
          !collection &&
          !docs.some((d) => d.id === deepLink)
        ) {
          const linked = await api<DocumentRow>(
            "documents/" + encodeURIComponent(deepLink),
            { signal: abort.signal },
          );
          docs.unshift(linked);
        }
        setRows(docs);
        setCollections(groups);
        setLoaded(true);
        setNotice("");
      } catch (e) {
        if (!abort.signal.aborted) {
          setRows([]);
          setCollections([]);
          setNotice(message(e));
        }
      }
      if (!abort.signal.aborted) timer = setTimeout(read, 5000);
    }
    void read();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [revision, collection, before, deepLink]);
  async function upload(file: File, documentId?: string) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setStatus("Validating " + file.name);
    try {
      if (
        !formats
          .split(",")
          .some((ext) => file.name.toLowerCase().endsWith(ext)) ||
        !file.size ||
        file.size > 8388608
      )
        throw Error("Choose a supported document or scan up to 8 MiB.");
      const hash = await crypto.subtle.digest(
        "SHA-256",
        await file.arrayBuffer(),
      );
      const receipt = await api<{ version_id: string; document_id: string }>(
        "uploads",
        json("POST", {
          filename: file.name,
          size: file.size,
          sha256: Array.from(new Uint8Array(hash), (x) =>
            x.toString(16).padStart(2, "0"),
          ).join(""),
          request_key: crypto.randomUUID(),
          document_id: documentId,
          collection_id: collection || null,
        }),
      );
      setStatus("Uploading " + file.name);
      await uploadBytes(receipt.version_id, file, (p) =>
        setStatus("Uploading " + file.name + " · " + p + "%"),
      );
      setStatus(file.name + " stored. Indexing is queued.");
      setSelected(receipt.document_id);
      refresh();
    } catch (e) {
      setStatus(message(e));
    } finally {
      setBusy(false);
    }
  }
  const writer = identity.permissions.includes("documents.upload");
  return (
    <div className="ax-page">
      <PageTitle description="Manage source files, inspect versions and follow indexing in this workspace.">
        {writer && (
          <button
            className="ax-btn primary"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            Upload document
          </button>
        )}
      </PageTitle>
      <input
        ref={input}
        hidden
        type="file"
        accept={formats}
        aria-label="Upload source file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = "";
        }}
      />
      <div className="ax-toolbar">
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12.5, fontWeight: 550, color: "var(--text-secondary)" }}>Collection</span>
          <SelectMenu
            ariaLabel="Collection"
            value={collection}
            options={[
              { value: "", label: "All documents" },
              ...collections.map((c) => ({ value: c.id, label: c.name })),
            ]}
            onChange={(val) => {
              setCollection(val);
              setPages([""]);
              setSelected("");
              setRows([]);
            }}
          />
        </div>
        {writer && (
          <button className="ax-btn" onClick={() => setCreating(!creating)}>
            New collection
          </button>
        )}
      </div>
      {creating && (
        <form
          className="ax-toolbar"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const c = await api<Collection>(
                "collections",
                json("POST", { name }),
              );
              setCollection(c.id);
              setPages([""]);
              setCreating(false);
              setName("");
              refresh();
            } catch (err) {
              setStatus(message(err));
            }
          }}
        >
          <input
            aria-label="Collection name"
            required
            maxLength={240}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="ax-btn primary">Create private collection</button>
        </form>
      )}
      {status && <p role="status">{status}</p>}
      {notice ? (
        <State title="Library unavailable">{notice}</State>
      ) : (
        <RecordBrowser
          rows={rows.map((r) => ({
            ...r,
            type: r.visibility,
            status: r.state,
          }))}
          selectedId={selected}
          onSelect={(r) => setSelected(r.id)}
          typeLabel="Visibility"
          empty={
            loaded ? "No documents in this collection" : "Loading documents…"
          }
          inspect={(r) => (
            <Inspector key={r.id} doc={r} refresh={refresh} replace={upload} />
          )}
        />
      )}
      {(hasNext || pages.length > 1) && (
        <nav className="ax-toolbar" aria-label="Document pages">
          <button
            className="ax-btn"
            disabled={pages.length === 1}
            onClick={() => setPages((p) => p.slice(0, -1))}
          >
            Previous page
          </button>
          <button
            className="ax-btn"
            disabled={!hasNext}
            onClick={() => setPages((p) => [...p, rows[rows.length - 1].id])}
          >
            Next page
          </button>
        </nav>
      )}
    </div>
  );
}
