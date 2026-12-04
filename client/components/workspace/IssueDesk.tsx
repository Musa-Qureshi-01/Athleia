"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { consoleRequest, message } from "@/lib/api";
import { useConsole } from "./ConsoleContext";
import { PageTitle, State } from "./ConsoleUI";

type Ticket = {
  id: string;
  title: string;
  details: string;
  priority: string;
  status: string;
  revision: number;
  reporter: string;
  assignee: string | null;
  private: boolean;
  asset_id: string | null;
  maintenance_id: string | null;
  compliance_id: string | null;
  message_id: string | null;
  updated_at: string;
};
type Detail = Ticket & {
  attachment: {
    document_id: string;
    version_id: string;
    filename: string;
  } | null;
  comments: { id: string; body: string; author: string; created_at: string }[];
  activity: {
    id: number;
    kind: string;
    previous_status?: string;
    current_status?: string;
    previous_priority?: string;
    current_priority?: string;
    previous_assignee?: string;
    current_assignee?: string;
    created_at: string;
  }[];
};
type Person = { id: string; email: string };
type DocumentOption = {
  id: string;
  name: string;
  active_version: string | null;
};
const priorities = ["low", "normal", "high", "critical"];
const labels: Record<string, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
};
const next: Record<string, string[]> = {
  open: ["in_progress"],
  in_progress: ["open", "resolved"],
  resolved: ["open", "closed"],
  closed: ["open"],
};

function newAttempt(
  ref: { current: { body: string; id: string } | undefined },
  body: object,
) {
  const wanted = JSON.stringify(body);
  if (ref.current?.body !== wanted)
    ref.current = { body: wanted, id: crypto.randomUUID() };
  return ref.current.id;
}

export function IssueDesk() {
  const { identity } = useConsole();
  const native =
    typeof location === "undefined"
      ? new URLSearchParams()
      : new URLSearchParams(location.search);
  const [evidence, setEvidence] = useState(() => native.get("evidence") || "");
  const [maintenance, setMaintenance] = useState(
    () => native.get("maintenance") || "",
  );
  const [compliance, setCompliance] = useState(
    () => native.get("compliance") || "",
  );
  const [asset, setAsset] = useState(() => native.get("asset") || "");
  const [selected, setSelected] = useState(() => native.get("issue"));
  const [creating, setCreating] = useState(
    () => !!(evidence || maintenance || compliance || asset),
  );
  const [rows, setRows] = useState<Ticket[]>();
  const [detail, setDetail] = useState<Detail>();
  const [people, setPeople] = useState<Person[]>([]);
  const [documents, setDocuments] = useState<DocumentOption[]>([]);
  const [documentStatus, setDocumentStatus] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [priority, setPriority] = useState("");
  const [mine, setMine] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const formAttempt = useRef<{ body: string; id: string } | undefined>(
    undefined,
  );
  const commentAttempt = useRef<{ body: string; id: string } | undefined>(
    undefined,
  );
  const pending = useRef(false);
  const canWrite = identity.permissions.includes("documents.upload");
  const admin = identity.permissions.includes("organization.manage");

  useEffect(() => {
    if (!creating || !canWrite) return;
    const controller = new AbortController();
    consoleRequest<DocumentOption[]>("documents", { signal: controller.signal })
      .then((rows) => {
        if (!controller.signal.aborted) {
          setDocuments(rows.filter((row) => row.active_version));
          setDocumentStatus("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setDocumentStatus("Document attachments are unavailable.");
      });
    return () => controller.abort();
  }, [creating, canWrite]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ mine: String(mine) });
    if (query.trim()) params.set("query", query.trim());
    if (filter) params.set("status", filter);
    if (priority) params.set("priority", priority);
    const timer = setTimeout(() => {
      consoleRequest<Ticket[]>("issues?" + params.toString(), {
        signal: controller.signal,
      })
        .then((response) => {
          if (!controller.signal.aborted) {
            setRows(response);
            setError("");
          }
        })
        .catch((error) => {
          if (!controller.signal.aborted) setError(message(error));
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, filter, priority, mine, refresh]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    consoleRequest<Detail>("issues/" + selected, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) {
          setDetail(value);
          setDetailError("");
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setDetail(undefined);
          setDetailError(message(error));
        }
      });
    return () => controller.abort();
  }, [selected, refresh]);
  useEffect(() => {
    const controller = new AbortController();
    consoleRequest<Person[]>("issues/assignees", { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setPeople(value);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const current = detail?.id === selected ? detail : undefined;

  async function change(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setNotice("");
    try {
      await action();
      setRefresh((value) => value + 1);
    } catch (error) {
      setNotice(message(error));
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }
  function choose(id: string | null) {
    setSelected(id);
    setDetailError("");
    setNotice("");
    const u = new URL(location.href);
    if (id) u.searchParams.set("issue", id);
    else u.searchParams.delete("issue");
    history.replaceState(history.state, "", u);
  }
  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      title: String(form.get("title")).trim(),
      details: String(form.get("details")).trim(),
      priority: form.get("priority"),
      asset_id: form.get("asset_id") || null,
      attachment_id: form.get("attachment_id") || null,
      compliance_id: form.get("compliance_id") || null,
      maintenance_id: form.get("maintenance_id") || null,
      message_id: evidence || null,
      private: form.has("private") || !!evidence || identity.evaluation,
    };
    const key = newAttempt(formAttempt, body);
    void change(async () => {
      const row = await consoleRequest<Ticket>("issues", {
        method: "POST",
        body: JSON.stringify({ ...body, request_key: key }),
      });
      formAttempt.current = undefined;
      setCreating(false);
      setEvidence("");
      setMaintenance("");
      setCompliance("");
      setAsset("");
      const u = new URL(location.href);
      u.searchParams.delete("evidence");
      u.searchParams.delete("maintenance");
      u.searchParams.delete("compliance");
      u.searchParams.delete("asset");
      history.replaceState(history.state, "", u);
      choose(row.id);
      setNotice("Issue opened.");
    });
  }
  function saveIssue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current) return;
    const form = new FormData(event.currentTarget);
    const assignee = form.get("assignee");
    void change(async () => {
      await consoleRequest("issues/" + current.id, {
        method: "PATCH",
        body: JSON.stringify({
          expected_revision: current.revision,
          status: form.get("status"),
          priority: form.get("priority"),
          ...(assignee !== null ? { assignee: assignee || null } : {}),
        }),
      });
      setNotice("Issue updated.");
    });
  }
  function comment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current) return;
    const element = event.currentTarget;
    const body = String(new FormData(element).get("comment")).trim();
    const key = newAttempt(commentAttempt, { body, issue: current.id });
    void change(async () => {
      await consoleRequest("issues/" + current.id + "/comments", {
        method: "POST",
        body: JSON.stringify({ body, request_key: key }),
      });
      commentAttempt.current = undefined;
      element.reset();
      setNotice("Comment added.");
    });
  }
  return (
    <div className="ax-page">
      <PageTitle description="Track workspace issues, ownership, evidence and decisions.">
        {canWrite && (
          <button
            type="button"
            className="ax-btn primary"
            onClick={() => setCreating(!creating)}
          >
            {creating ? "Close draft" : "New issue"}
          </button>
        )}
      </PageTitle>
      {notice && <p role="status">{notice}</p>}
      {creating && canWrite && (
        <form className="ax-panel ax-form" onSubmit={create}>
          <h2>Review new issue</h2>
          {evidence && (
            <p>
              Draft linked to an Assistant reply. Review the title and details
              before saving. Access is private.
            </p>
          )}
          {(maintenance || compliance || asset) && (
            <p>
              Review this draft and confirm the linked workspace evidence before
              opening the issue.
            </p>
          )}
          <label>
            Title
            <input
              name="title"
              required
              maxLength={160}
              defaultValue={
                maintenance
                  ? "Review maintenance anomaly"
                  : compliance
                    ? "Review compliance assessment"
                    : ""
              }
            />
          </label>
          <label>
            Details
            <textarea name="details" rows={3} maxLength={6000} />
          </label>
          <label>
            Priority
            <select name="priority" defaultValue="normal">
              {priorities.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <details open={maintenance || compliance || asset ? true : undefined}>
            <summary>Link authorized evidence</summary>
            <div className="ax-form">
              <label>
                Asset UUID
                <input name="asset_id" defaultValue={asset} />
              </label>
              <label>
                Document attachment
                <select name="attachment_id" disabled={!!documentStatus}>
                  <option value="">No attachment</option>
                  {documents.map((document) => (
                    <option key={document.id} value={document.active_version!}>
                      {document.name}
                    </option>
                  ))}
                </select>
              </label>
              {documentStatus && <p role="status">{documentStatus}</p>}
              <label>
                Compliance assessment UUID
                <input name="compliance_id" defaultValue={compliance} />
              </label>
              <label>
                Maintenance assessment UUID
                <input name="maintenance_id" defaultValue={maintenance} />
              </label>
            </div>
          </details>
          {!identity.evaluation && !evidence && (
            <label>
              <input name="private" type="checkbox" /> Keep issue private
            </label>
          )}
          <button className="ax-btn primary" disabled={busy}>
            Create issue
          </button>
        </form>
      )}
      <div className="ax-toolbar">
        <input
          aria-label="Search issues"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search title or details"
          maxLength={120}
        />
        <select
          aria-label="Issue status"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="">All states</option>
          {Object.entries(labels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Issue priority"
          value={priority}
          onChange={(event) => setPriority(event.target.value)}
        >
          <option value="">All priorities</option>
          {priorities.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={mine}
            onChange={(event) => setMine(event.target.checked)}
          />{" "}
          My issues
        </label>
      </div>
      {error && <State title="Could not load issues">{error}</State>}
      {!rows && !error && <p role="status">Loading issues…</p>}
      {detailError && <State title="Issue unavailable">{detailError}</State>}
      {current && (
        <section className="ax-panel ax-form">
          <div className="ax-toolbar">
            <h2>{current.title}</h2>
            <button
              type="button"
              className="ax-btn"
              onClick={() => choose(null)}
            >
              Close issue details
            </button>
          </div>
          <p>
            {labels[current.status]} · {current.priority}
            {current.private ? " · Private" : ""}
          </p>
          {current.assignee && (
            <p>
              Assignee{" "}
              {people.find((person) => person.id === current.assignee)?.email ??
                current.assignee}
            </p>
          )}
          <p className="whitespace-pre-wrap break-words">{current.details}</p>
          {current.attachment && (
            <Link
              href={
                "/workspace/documents?doc=" +
                current.attachment.document_id +
                "&version=" +
                current.attachment.version_id
              }
            >
              {current.attachment.filename}
            </Link>
          )}
          {(current.asset_id ||
            current.maintenance_id ||
            current.compliance_id ||
            current.message_id) && (
            <details>
              <summary>Linked evidence</summary>
              <dl className="ax-meta">
                {current.asset_id && (
                  <>
                    <dt>Canonical asset</dt>
                    <dd>{current.asset_id}</dd>
                  </>
                )}
                {current.maintenance_id && (
                  <>
                    <dt>Maintenance assessment</dt>
                    <dd>{current.maintenance_id}</dd>
                  </>
                )}
                {current.compliance_id && (
                  <>
                    <dt>Compliance assessment</dt>
                    <dd>{current.compliance_id}</dd>
                  </>
                )}
                {current.message_id && (
                  <>
                    <dt>Assistant reply</dt>
                    <dd>Private transcript reference</dd>
                  </>
                )}
              </dl>
            </details>
          )}
          {canWrite &&
            (admin ||
              [current.reporter, current.assignee].includes(
                identity.subject,
              )) && (
              <form
                key={current.revision + ":" + current.id}
                className="ax-form"
                onSubmit={saveIssue}
              >
                <h3>Update issue</h3>
                <label>
                  Status
                  <select name="status" defaultValue={current.status}>
                    {[current.status, ...(next[current.status] ?? [])].map(
                      (item) => (
                        <option key={item} value={item}>
                          {labels[item]}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  Priority
                  <select name="priority" defaultValue={current.priority}>
                    {priorities.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
                {((admin && !current.private) ||
                  (current.reporter === identity.subject &&
                    (!current.assignee ||
                      current.assignee === identity.subject))) && (
                  <label>
                    Assignee
                    <select
                      name="assignee"
                      defaultValue={current.assignee ?? ""}
                    >
                      <option value="">Unassigned</option>
                      {(admin && !current.private
                        ? people
                        : [{ id: identity.subject, email: "Assign to me" }]
                      ).map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.email}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button className="ax-btn" disabled={busy}>
                  Save issue changes
                </button>
              </form>
            )}
          <h3>Comments</h3>
          {!current.comments.length && <p>No comments.</p>}
          {current.comments.map((item) => (
            <article key={item.id}>
              <small>
                {people.find((person) => person.id === item.author)?.email ??
                  (item.author === identity.subject
                    ? "You"
                    : "Workspace member")}{" "}
                · {new Date(item.created_at).toLocaleString()}
              </small>
              <p className="whitespace-pre-wrap break-words">{item.body}</p>
            </article>
          ))}
          {canWrite && (
            <form className="ax-form" onSubmit={comment}>
              <label>
                Add comment
                <textarea name="comment" required maxLength={4000} />
              </label>
              <button className="ax-btn" disabled={busy}>
                Post comment
              </button>
            </form>
          )}
          <details>
            <summary>Activity history</summary>
            {current.activity.map((item) => (
              <p key={item.id}>
                {new Date(item.created_at).toLocaleString()} · {item.kind}
                {item.previous_status &&
                item.current_status &&
                item.previous_status !== item.current_status
                  ? " · " +
                    labels[item.previous_status] +
                    " → " +
                    labels[item.current_status]
                  : ""}
                {item.previous_priority &&
                item.previous_priority !== item.current_priority
                  ? ` · Priority ${item.previous_priority} → ${item.current_priority}`
                  : ""}
                {item.previous_assignee !== item.current_assignee
                  ? item.current_assignee
                    ? " · Assignment changed"
                    : " · Assignment removed"
                  : ""}
              </p>
            ))}
          </details>
        </section>
      )}
      {rows &&
        (rows.length ? (
          <div className="ax-panel overflow-x-auto">
            <table className="ax-table">
              <thead>
                <tr>
                  <th>Issue</th>
                  <th>Priority</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <button
                        className="ax-text-link"
                        aria-current={selected === row.id ? "true" : undefined}
                        onClick={() => choose(row.id)}
                      >
                        {row.title}
                      </button>
                    </td>
                    <td>{row.priority}</td>
                    <td>{labels[row.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <State title="No issues match your filters" />
        ))}
    </div>
  );
}
