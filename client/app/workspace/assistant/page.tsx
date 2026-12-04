"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { History, Plus, Send, SlidersHorizontal, X } from "lucide-react";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { PageTitle, State } from "@/components/workspace/ConsoleUI";
import {
  ConsoleRequestError,
  message,
  fetchAssistantConversations,
  fetchAssistantConversationDetail,
  fetchAssistantModels,
  sendAssistantChatMessage,
  submitAssistantFeedback,
  type AssistantConversation as Conversation,
  type AssistantMessage as Turn,
} from "@/lib/api";
import { getCorpusDocuments } from "@/lib/corpus-store";
import { previewEvidence } from "@/lib/console-api";
import { evaluationKey, evaluationQuery } from "@/lib/evaluation";
import { metadataAccess, metadataCall, metadataHref, metadataVisible, type Citation } from "@/lib/data-intelligence";

type PreviewConversation = Conversation & { messages: Turn[] };

function MetadataAssistant({ target, preview }: { target: string | null; preview?: boolean }) {
  const [draft, setDraft] = useState(preview ? "Who owns this table and what quality checks exist?" : "");
  const [result, setResult] = useState<{ answer: string; citations: Citation[] } | null>(
    preview
      ? {
          answer:
            "Turbine Vibration Hourly (prod_warehouse.telemetry.plant_a.turbine_vibration_hourly) is owned by Reliability Engineering. Two ISO 10816-3 checks (bearing_rms_non_negative, asset_id_not_null) passed on the latest run, and stator_temp_upper_bound flagged rows above 135 °C. (Evaluation UI showcase — backend queries are blocked.)",
          citations: [
            { title: "turbine_vibration_hourly", href: metadataHref("catalog") + "?kind=table&asset=preview-table-turbine-telemetry", version: 2.4 },
            { title: "Quality results", href: metadataHref("quality") + "?kind=table&asset=preview-table-turbine-telemetry" },
          ],
        }
      : null,
  );
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  return (
    <div className="ax-page ax-metadata">
      <PageTitle description={preview ? "Ask about tables, ownership, quality checks and recorded lineage. (Evaluation UI showcase)" : "Ask about tables, ownership, quality checks and recorded lineage."} />
      <p><Link className="ax-text-link" href="/workspace/assistant">Back to document questions</Link></p>
      <form className="ax-panel ax-form" onSubmit={async (event) => {
        event.preventDefault();
        if (preview) return;
        const controller = new AbortController();
        request.current = controller;
        setPending(true); setError(""); setResult(null);
        try {
          const answer = await metadataCall<{ answer: string; citations: Citation[] }>(
            "ask", "POST", { question: draft.trim(), target }, controller.signal,
          );
          if (!controller.signal.aborted) setResult(answer);
        } catch (e) {
          if (!controller.signal.aborted) setError(message(e));
        } finally {
          if (!controller.signal.aborted) setPending(false);
        }
      }}>
        <label>Metadata question<textarea rows={3} required minLength={2} maxLength={400}
          placeholder={target ? "Who owns this table?" : 'What quality checks exist for "service.database.schema.table"?'}
          value={draft} onChange={(event) => setDraft(event.target.value)} /></label>
        <button className="ax-btn primary" disabled={preview || pending || draft.trim().length < 2}>
          <Send size={14} /> {preview ? "Blocked in Evaluation" : pending ? "Checking OpenMetadata…" : "Ask about data"}
        </button>
      </form>
      {error && <State title="Metadata answer unavailable">
        {error} <Link href={metadataHref("overview")}>Connection settings</Link>
      </State>}
      {result && <section className="ax-panel" aria-live="polite">
        <h2>OpenMetadata answer</h2><p className="ax-metadata-description">{result.answer}</p>
        {result.citations.length > 0 && <ul>{result.citations.map((source) => (
          <li key={source.href}><Link className="ax-text-link" href={source.href}>{source.title}</Link>
            {source.version !== undefined ? ` · version ${source.version}` : ""}</li>
        ))}</ul>}
      </section>}
    </div>
  );
}

function ConversationDesk({ initial }: { initial: string }) {
  const { identity } = useConsole();
  const live = !identity.local;
  const canSend = !live || identity.permissions.includes("query.run");
  const docs = getCorpusDocuments(identity);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const previewKey = evaluationKey("conversations");
  const [previewHistory, setPreviewHistory] = useState<PreviewConversation[]>(() =>
    live ? [] : JSON.parse(sessionStorage.getItem(previewKey) ?? "[]"),
  );
  const [savedHistory, setHistory] = useState<Conversation[]>([]);
  const history = live ? savedHistory : previewHistory;
  const [active, setActive] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState<
    "denied" | "unavailable" | null
  >(null);
  const [pending, setPending] = useState<"opening" | "sending" | null>(null);
  const [model, setModel] = useState("auto");
  const [models, setModels] = useState<{ id: string; name: string }[]>([]);
  const [deep, setDeep] = useState(false);
  const [context, setContext] = useState("");
  const [generation, retry] = useState(0);
  const [rated, setRated] = useState<string[]>([]);
  const loader = useRef<AbortController | null>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLTextAreaElement>(null);
  const attachmentRequest = useRef(0);
  const [attachment, setAttachment] = useState<{
    name: string;
    text: string;
  } | null>(null);
  useEffect(() => {
    if (!live) return;
    const c = new AbortController();
    fetchAssistantConversations(c.signal)
      .then((r) => {
        if (!c.signal.aborted) {
          setHistory(r);
          setHistoryError(null);
          setHistoryLoaded(true);
        }
      })
      .catch((e) => {
        if (!c.signal.aborted)
          setHistoryError(
            e instanceof ConsoleRequestError && [401, 403].includes(e.status)
              ? "denied"
              : "unavailable",
          );
      });
    fetchAssistantModels(c.signal)
      .then((r) => {
        if (!c.signal.aborted) setModels(r);
      })
      .catch(() => {});
    return () => {
      c.abort();
    };
  }, [live, generation]);
  useEffect(() => () => loader.current?.abort(), []);
  useEffect(() => {
    const panel = transcript.current;
    if (panel) panel.scrollTop = panel.scrollHeight;
  }, [turns, pending]);

  const source = docs.find((doc) => doc.id === context);
  const conversation = history.find((item) => item.conversation_id === active);

  function clearContext() {
    attachmentRequest.current += 1;
    setAttachment(null);
    setContext("");
  }

  function newConversation() {
    setTurns([]);
    setActive("");
    setDraft("");
    setError("");
    setShowHistory(false);
    clearContext();
    question.current?.focus();
  }

  async function open(id: string) {
    if (!live) {
      const selected = previewHistory.find((item) => item.conversation_id === id);
      if (!selected) return;
      newConversation();
      setActive(id);
      setTurns(selected.messages);
      return;
    }
    loader.current?.abort();
    const c = new AbortController();
    loader.current = c;
    setActive(id);
    setShowHistory(false);
    setError("");
    setTurns([]);
    setDraft("");
    clearContext();
    setPending("opening");
    try {
      const r = await fetchAssistantConversationDetail(id, c.signal);
      if (!c.signal.aborted) setTurns(r.messages);
    } catch (e) {
      if (!c.signal.aborted) {
        setActive("");
        setError(message(e));
      }
    } finally {
      if (!c.signal.aborted) setPending(null);
    }
  }
  async function send() {
    const q = draft.trim();
    if (!canSend || pending || !q) return;
    if (!live) {
      const searchDocs = source ? [source] : docs;
      const localSources = attachment ? [{
        id: "attachment", name: attachment.name, type: "text/plain", size: "", uploadedAt: "",
        chunks: [{ id: "attachment", section: "Attached excerpt", text: attachment.text, page: 1, score: 1 }],
      }, ...searchDocs] : searchDocs;
      const citations = previewEvidence(q, localSources);
      const messages: Turn[] = [...turns, { role: "user", content: q }, {
        role: "assistant",
        content: citations.length ? "I found these matching excerpts in your evaluation library." : "No matching excerpts. Try a document title or an exact equipment tag.",
        citations,
      }];
      const id = active || crypto.randomUUID();
      const next = [{ conversation_id: id, title: conversation?.title || q.slice(0, 72), messages },
        ...previewHistory.filter((item) => item.conversation_id !== id)].slice(0, 20);
      try {
        sessionStorage.setItem(previewKey, JSON.stringify(next));
        setPreviewHistory(next);
        setTurns(messages);
        setActive(id);
        setDraft("");
        setError("");
      } catch {
        setError("This tab has run out of space for evaluation activity.");
      }
      return;
    }
    const prefix = [
      source && [source.name, ...source.chunks.map((c) => c.text)].join("\n"),
      attachment && [attachment.name, attachment.text].join("\n"),
    ]
      .filter(Boolean)
      .join("\n\n");
    const payload = prefix ? prefix + "\n\n" + q : q;
    if (Array.from(payload).length > 12000) {
      setError(
        "Shorten your question or remove some context. The limit is 12,000 characters.",
      );
      return;
    }
    setPending("sending");
    setError("");
    try {
      const r = await sendAssistantChatMessage({
        conversation_id: active || undefined,
        message: payload,
        model,
        mode: deep ? "deep_think" : "standard",
        allow_external_search: false,
      });
      if (!r.answer) throw Error("The Assistant returned no answer.");
      setTurns((t) => [
        ...t,
        { role: "user", content: q },
        { ...r, role: "assistant", content: r.answer },
      ]);
      setDraft((current) => (current === draft ? "" : current));
      setActive(r.conversation_id);
      if (!active)
        setHistory((h) => [
          { conversation_id: r.conversation_id, title: q.slice(0, 72) },
          ...h,
        ]);
    } catch (e) {
      setError(message(e));
    } finally {
      setPending(null);
    }
  }
  return (
    <div className="ax-page ax-assistant-page">
      <PageTitle description="Ask a question and review the sources behind the answer.">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {live && !identity.evaluation && (
            <Link className="ax-btn" href="/workspace/integrations?view=runs">
              Tool workflows
            </Link>
          )}
          {metadataAccess(identity) && canSend && (
            <Link className="ax-btn" href="/workspace/assistant?metadata=1">
              Ask about enterprise data
            </Link>
          )}
        </div>
      </PageTitle>
      <div className="ax-chat">
        <aside
          className="ax-panel ax-chat-history"
          aria-label="Conversation history"
        >
          <h2 className="ax-chat-history-heading">Conversations</h2>
          <button
            type="button"
            className="ax-btn ax-chat-history-toggle"
            aria-expanded={showHistory}
            aria-controls="assistant-history"
            onClick={() => setShowHistory(!showHistory)}
          >
            <History size={16} aria-hidden="true" /> Conversations
          </button>
          <div
            id="assistant-history"
            className={
              showHistory
                ? "ax-chat-history-list is-expanded"
                : "ax-chat-history-list"
            }
          >
            {historyError ? (
              <div className="ax-chat-history-status" role="status">
                <p>
                  {historyError === "denied"
                    ? "Conversation history is unavailable for this workspace."
                    : "Could not load conversations."}
                </p>
                {historyError === "unavailable" && (
                  <button
                    type="button"
                    className="ax-btn"
                    onClick={() => {
                      setHistoryError(null);
                      setHistoryLoaded(false);
                      retry((v) => v + 1);
                    }}
                  >
                    Retry history
                  </button>
                )}
              </div>
            ) : history.length ? (
              history.map((item) => (
                <button
                  key={item.conversation_id}
                  type="button"
                  disabled={!!pending}
                  className="ax-chat-history-item"
                  aria-current={
                    active === item.conversation_id ? "true" : undefined
                  }
                  onClick={() => void open(item.conversation_id)}
                >
                  {item.title || "Untitled conversation"}
                </button>
              ))
            ) : (
              <p role="status" className="ax-chat-history-status">
                {!live
                  ? "No conversations in this evaluation yet."
                  : historyLoaded
                    ? "No saved conversations."
                    : "Loading conversations…"}
              </p>
            )}
          </div>
        </aside>
        <section
          className="ax-panel ax-conversation"
          aria-label="Assistant conversation"
        >
          <header className="ax-chat-heading">
            <h2>{conversation?.title || "New conversation"}</h2>
            <button
              type="button"
              className="ax-btn"
              disabled={!!pending}
              onClick={newConversation}
            >
              <Plus size={16} aria-hidden="true" /> New conversation
            </button>
          </header>
          <div
            ref={transcript}
            className="ax-chat-transcript"
            aria-live="polite"
            aria-busy={pending === "opening"}
          >
            {turns.length ? (
              turns.map((m, i) => (
                <article
                  key={m.message_id || i}
                  className={
                    m.role === "user"
                      ? "ax-chat-turn ax-chat-user"
                      : "ax-chat-turn"
                  }
                >
                  <strong>
                    {m.role === "assistant"
                      ? "Axios Assistant"
                      : m.role === "user"
                        ? "You"
                        : "System"}
                  </strong>
                  <p>
                    {m.content ||
                      (m.state === "failed"
                        ? "Generation failed."
                        : "Generation pending.")}
                  </p>
                  {m.citations?.map((c, j) => (
                    <details key={j}>
                      <summary>{c.source_title}</summary>
                      <blockquote>{c.snippet}</blockquote>
                      {c.document_id && c.version_id && (
                        <Link
                          className="ax-text-link"
                          href={
                            "/workspace/documents?doc=" +
                            encodeURIComponent(c.document_id) +
                            "&version=" +
                            encodeURIComponent(c.version_id)
                          }
                        >
                          View source version{c.page ? " · page " + c.page : ""}
                        </Link>
                      )}
                    </details>
                  ))}
                  {m.tool_calls?.map((t, j) => (
                    <details key={j}>
                      <summary>{t.tool_name}</summary>
                      {t.output_summary}
                    </details>
                  ))}
                  {m.requires_approval && <p>Approval required.</p>}
                  {m.suggested_followups?.map((q) => (
                    <button
                      key={q}
                      className="ax-btn"
                      onClick={() => {
                        setDraft(q);
                        question.current?.focus();
                      }}
                    >
                      {q}
                    </button>
                  ))}
                  <div className="ax-toolbar">
                    <button
                      className="ax-text-link"
                      onClick={() =>
                        navigator.clipboard
                          .writeText(m.content)
                          .catch(() => setError("Clipboard unavailable."))
                      }
                    >
                      Copy
                    </button>
                    {!identity.local && m.role === "assistant" && m.message_id &&
                      identity.permissions.includes("documents.upload") && (
                        <Link className="ax-text-link" href={"/workspace/issues?evidence=" + encodeURIComponent(m.message_id)}>
                          Draft issue from this answer
                        </Link>
                      )}
                    {m.role === "assistant" &&
                      m.message_id &&
                      [5, 1].map((score) => (
                        <button
                          className="ax-text-link"
                          key={score}
                          disabled={
                            !identity.permissions.includes(
                              "assistant.feedback",
                            ) || rated.includes(m.message_id!)
                          }
                          onClick={async () => {
                            try {
                              await submitAssistantFeedback(
                                m.message_id!,
                                score,
                              );
                              setRated((r) => [...r, m.message_id!]);
                            } catch (e) {
                              setError(message(e));
                            }
                          }}
                        >
                          {score === 5 ? "Helpful" : "Unhelpful"}
                        </button>
                      ))}
                  </div>
                </article>
              ))
            ) : pending === "opening" ? (
              <p className="ax-chat-empty" role="status">
                Loading conversation…
              </p>
            ) : (
              <div className="ax-chat-empty">
                <h3>What would you like to know?</h3>
                {canSend && !active && (
                  <div
                    className="ax-chat-prompts"
                    aria-label="Suggested questions"
                  >
                    {[
                      "What inspection procedures are available?",
                      "Which documents cover equipment maintenance?",
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        className="ax-btn"
                        onClick={() => {
                          setDraft(prompt);
                          question.current?.focus();
                        }}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {pending === "sending" && (
              <p className="ax-chat-progress" role="status">
                Axios is preparing an answer…
              </p>
            )}
          </div>
          {!live ? (
            <State title="Assistant preview">
              Try a question to find matching passages in this tab. Generated answers are available in a signed-in workspace.
            </State>
          ) : !canSend ? (
            <State title="Sending is unavailable">
              Your account lacks permission to ask questions in this workspace.
            </State>
          ) : null}
          {error && (
            <div className="ax-chat-error" role="alert">
              {error}
            </div>
          )}
          <form
            className="ax-form ax-chat-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <label>
              Question
              <textarea
                ref={question}
                rows={2}
                maxLength={12000}
                placeholder="Ask about a document, process or asset…"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
            </label>
            {(source || attachment) && (
              <div className="ax-chat-context" aria-label="Selected context">
                {source && (
                  <button
                    type="button"
                    className="ax-btn"
                    disabled={!!pending}
                    aria-label={"Remove source " + source.name}
                    onClick={() => setContext("")}
                  >
                    {source.name} <X size={14} aria-hidden="true" />
                  </button>
                )}
                {attachment && (
                  <button
                    type="button"
                    className="ax-btn"
                    disabled={!!pending}
                    aria-label={"Remove attachment " + attachment.name}
                    onClick={() => {
                      attachmentRequest.current += 1;
                      setAttachment(null);
                    }}
                  >
                    {attachment.name} <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
            <div className="ax-chat-composer-actions">
              <details className="ax-chat-options">
                <summary>
                  <SlidersHorizontal size={16} aria-hidden="true" /> {live ? "Context and model" : "Context"}
                </summary>
                <div className="ax-form ax-chat-options-fields">
                  <label>
                    Source document
                    <select
                      value={context}
                      onChange={(e) => setContext(e.target.value)}
                    >
                      <option value="">No document selected</option>
                      {docs
                        .filter((d) => d.chunks.length)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Attach a text excerpt
                    <input
                      type="file"
                      accept=".txt,.md,.csv"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.currentTarget.value = "";
                        if (!f) return;
                        const request = ++attachmentRequest.current;
                        if (f.size > 12000) {
                          setError("Choose a text excerpt of 12 KB or less.");
                          return;
                        }
                        try {
                          const text = await f.text();
                          if (request === attachmentRequest.current) {
                            setAttachment({ name: f.name, text });
                            setError("");
                          }
                        } catch {
                          setError("The file could not be read.");
                        }
                      }}
                    />
                  </label>
                  {live && <><label>
                    Model
                    <select
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                    >
                      <option value="auto">Automatic selection</option>
                      {models
                        .filter((m) => m.id !== "auto")
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    <span>
                      <input
                        type="checkbox"
                        checked={deep}
                        onChange={(e) => setDeep(e.target.checked)}
                      />{" "}
                      Extended reasoning
                    </span>
                  </label></>}
                </div>
              </details>
              <button
                className="ax-btn primary"
                disabled={!canSend || !!pending || !draft.trim()}
              >
                <Send size={14} />
                {pending === "sending" ? "Sending…" : "Send question"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
function Assistant() {
  const p = useSearchParams();
  const { identity } = useConsole();
  const q = identity.local ? (p.get("q") || evaluationQuery("assistant")) : p.get("q") || p.get("prompt") || "";
  const metadata = p.get("metadata");
  if (metadata && metadataVisible(identity) && (identity.evaluation || identity.permissions.includes("query.run")))
    return <MetadataAssistant key={identity.scope + metadata} target={metadata === "1" ? null : metadata} preview={!metadataAccess(identity)} />;
  return (
    <ConversationDesk key={JSON.stringify([identity.scope, q])} initial={q} />
  );
}
export default function Page() {
  return (
    <Suspense>
      <Assistant />
    </Suspense>
  );
}
