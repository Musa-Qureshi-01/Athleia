"use client";
import Image from "next/image";
import { Suspense, useEffect, useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { FileUp } from "lucide-react";
import { useConsole } from "@/components/workspace/ConsoleContext";
import {
  PageTitle,
  Pin,
  RecordActions,
  State,
} from "@/components/workspace/ConsoleUI";
import { RecordBrowser, Metadata } from "@/components/workspace/RecordBrowser";
import {
  getCorpusDocuments,
  saveCorpusDocuments,
  addCorpusDocument,
} from "@/lib/corpus-store";
import { scopedGateway } from "@/lib/console-registry";
import { gatewayNotice, message } from "@/lib/console-api";
import { LiveLibrary } from "@/components/workspace/LiveLibrary";

function PreviewLibrary() {
  const { identity, visit, prefs, pin } = useConsole();
  const params = useSearchParams();
  const id = params.get("doc");
  const [docs, setDocs] = useState(() => getCorpusDocuments(identity));
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(params.get("action") === "upload");
  const file = useRef<HTMLInputElement>(null);
  const canAdd =
    identity.local ||
    (scopedGateway && identity.permissions.includes("documents.upload"));
  useEffect(() => {
    if (id && getCorpusDocuments(identity).some((d) => d.id === id))
      visit("doc:" + id);
  }, [id, identity, visit]);
  async function add(files: FileList | null) {
    if (!files || busy || !canAdd) return;
    setBusy(true);
    setNotice("");
    const failures: string[] = [];
    for (const f of Array.from(files)) {
      try {
        await addCorpusDocument(f, identity);
      } catch (error) {
        failures.push(f.name + " — " + message(error));
      }
    }
    setDocs(getCorpusDocuments(identity));
    setBusy(false);
    setNotice(failures.join(" · "));
    if (file.current) file.current.value = "";
  }
  function select(docId: string) {
    const u = new URL(location.href);
    u.searchParams.set("doc", docId);
    window.history.pushState(null, "", u);
  }
  const rows = docs.map((d) => ({ ...d, status: d.state || "Preview data" }));
  return (
    <div className="ax-page">
      <PageTitle description="Inspect source documents, their metadata and available passages.">
        {canAdd && (
          <button className="ax-btn primary" onClick={() => setAdding(!adding)}>
            <FileUp size={15} />
            {identity.local ? "Add preview files" : "Upload documents"}
          </button>
        )}
      </PageTitle>
      {identity.local ? (
        <p className="ax-caption">
          Evaluation library · Files up to 1 MB stay in this tab. Search can read
          text excerpts from TXT, Markdown and CSV files.
        </p>
      ) : (
        <State
          title={
            scopedGateway
              ? "Workspace library"
              : "Organization library unavailable"
          }
        >
          {scopedGateway
            ? "Documents uploaded to this workspace appear here."
            : gatewayNotice}
        </State>
      )}
      {adding && canAdd && (
        <div
          className="ax-panel"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void add(e.dataTransfer.files);
          }}
        >
          <h2>
            {identity.local
              ? "Add files to this preview"
              : "Upload to ingestion"}
          </h2>
          <p>Drop files here or choose them from your device.</p>
          <input
            type="file"
            multiple
            disabled={busy}
            ref={file}
            aria-label="Choose documents"
            onChange={(e) => void add(e.target.files)}
          />
        </div>
      )}
      {busy && <p role="status">Adding files…</p>}
      {notice && <State title="Library status">{notice}</State>}
      {id && !rows.some((r) => r.id === id) && (
        <State title="Document unavailable">
          This document is no longer in the current library.
        </State>
      )}
      <RecordBrowser
        rows={rows}
        selectedId={id}
        onSelect={(r) => select(r.id)}
        inspect={(r) => (
          <>
            <div className="ax-section-title">
              <h2>Document details</h2>
              <div className="ax-record-tools">
                <Pin id={"doc:" + r.id} title={r.name} />
                <RecordActions label={"Actions for " + r.name}>
                  <button
                    onClick={async () => {
                      try {
                        const url = new URL(location.pathname, location.origin);
                        url.searchParams.set("doc", r.id);
                        await navigator.clipboard.writeText(url.href);
                        setNotice("Document link copied.");
                      } catch {
                        setNotice("The clipboard is unavailable.");
                      }
                    }}
                  >
                    Copy document link
                  </button>
                  <button
                    className="ax-btn"
                    onClick={() => {
                      if (
                        !confirm("Remove this entry from the current library?")
                      )
                        return;
                      const next = docs.filter((d) => d.id !== r.id);
                      saveCorpusDocuments(next, identity);
                      setDocs(next);
                      if (prefs.favorites.includes("doc:" + r.id))
                        pin("doc:" + r.id);
                      window.history.replaceState(null, "", location.pathname);
                    }}
                  >
                    Remove from this library
                  </button>
                </RecordActions>
              </div>
            </div>
            <h3>{r.name}</h3>
            <Metadata
              fields={[
                ["Type", r.type],
                ["Size", r.size],
                ["State", r.status],
              ]}
            />
            {r.fileUrl && (
              <a className="ax-btn" download={r.name} href={r.fileUrl}>
                Download original
              </a>
            )}
            {r.fileUrl &&
              r.type.startsWith("image/") &&
              !r.type.includes("svg") && (
                <Image
                  unoptimized
                  alt={r.name}
                  src={r.fileUrl}
                  width={420}
                  height={300}
                  style={{ width: "100%", height: "auto" }}
                />
              )}
            {r.fileUrl &&
              ["application/pdf", "text/plain"].includes(r.type) && (
                <iframe
                  title={"Original file " + r.name}
                  sandbox=""
                  width="100%"
                  height="320"
                  src={r.fileUrl}
                />
              )}
            {r.chunks.map((c) => (
              <section key={c.id}>
                <h3>{c.section}</h3>
                <small>Page {c.page}</small>
                <blockquote>{c.text}</blockquote>
              </section>
            ))}
            {!r.chunks.length && (
              <p>Indexed passages are unavailable for this file.</p>
            )}
          </>
        )}
      />
    </div>
  );
}
export default function Documents() {
  const {identity}=useConsole();
  return (
    <Suspense>
      {identity.local ? <PreviewLibrary /> : <LiveLibrary key={identity.scope} />}
    </Suspense>
  );
}
