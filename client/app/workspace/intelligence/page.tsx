"use client";
import { useState } from "react";
import { PageTitle, State } from "@/components/workspace/ConsoleUI";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { message, previewEvidence } from "@/lib/console-api";
import { getCorpusDocuments } from "@/lib/corpus-store";
import { scopedGateway } from "@/lib/console-registry";
import { sendAssistantChatMessage, type AssistantReply } from "@/lib/api";
import Link from "next/link";
export default function Intelligence() {
  const { identity } = useConsole();
  const live = !identity.local && scopedGateway;
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState<AssistantReply | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="ax-page">
      <PageTitle />
      <div className="ax-split">
        <div>
          <form
            className="ax-panel ax-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (identity.local && query.trim()) {
                const citations = previewEvidence(query, getCorpusDocuments(identity));
                setResponse({
                  role: "assistant",
                  content: "",
                  conversation_id: "",
                  answer: citations.length ? "Matching excerpts are shown in Supporting evidence." : "No matching evidence in this evaluation library.",
                  citations,
                });
                return;
              }
              if (!live || busy || !query.trim()) return;
              setBusy(true);
              setError("");
              setResponse(null);
              try {
                const result = await sendAssistantChatMessage({message:query,allow_external_search:false});
                setResponse(result);
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <h2>Grounded inquiry</h2>
            <label>
              Question
              <textarea
                rows={5}
                value={query}
                placeholder="Ask a question about your source material…"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button
              className="ax-btn primary"
              disabled={!query.trim() || busy || (!live && !identity.local)}
            >
              {busy ? "Analyzing…" : identity.local ? "Find supporting evidence" : "Run inquiry"}
            </button>
          </form>
          {identity.local ? <State title="Intelligence preview">
            Find matching evidence in sample and local text documents. Generated answers require a signed-in workspace.
          </State> : !live && (
            <State title="Reasoning unavailable">
              Cited answers require a connected, tenant-authorized reasoning
              service.
            </State>
          )}
          {error && <State title="Inquiry failed">{error}</State>}
          {response && (
            <article className="ax-panel">
              <h2>Answer</h2>
              <p>{response.answer}</p>

            </article>
          )}
        </div>
        <aside className="ax-panel">
          <h2>Supporting evidence</h2>
          {response?.citations?.length ? (
            response.citations.map((c, i) => (
              <section key={i}>
                <h3>{c.source_title}</h3>
                <small>
                  {c.page ? "Page "+c.page : ""}
                </small>
                <blockquote>{c.snippet}</blockquote>
                {c.document_id && c.version_id && <Link href={"/workspace/documents?doc="+c.document_id+"&version="+c.version_id}>View source version</Link>}
              </section>
            ))
          ) : (
            <p>
              Source references appear here when an inquiry returns evidence.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
