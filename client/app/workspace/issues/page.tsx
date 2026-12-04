"use client";
import { useState } from "react";
import { PageTitle, State } from "@/components/workspace/ConsoleUI";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { IssueDesk } from "@/components/workspace/IssueDesk";
import { evaluationKey } from "@/lib/evaluation";
import {
  Metadata,
  RecordBrowser,
  type RecordRow,
} from "@/components/workspace/RecordBrowser";
type Issue = RecordRow & {
  asset: string;
  summary: string;
  priority: string;
  date: string;
};
export default function Issues() {
  const { identity } = useConsole();
  return identity.local ? <EvaluationIssues /> : <IssueDesk />;
}
function EvaluationIssues() {
  const { identity } = useConsole();
  const key = identity.local ? evaluationKey("issues") : "axios.issues.v2." + identity.scope;
  const storage = identity.local ? sessionStorage : localStorage;
  const [rows, setRows] = useState<Issue[]>(() => {
    try {
      const r = JSON.parse(storage.getItem(key) || "[]");
      return Array.isArray(r) ? r : [];
    } catch {
      return [];
    }
  });
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  function save(next: Issue[]) {
    try {
      storage.setItem(key, JSON.stringify(next));
      setRows(next);
      setError("");
      return true;
    } catch {
      setError(
        "This browser could not save the request. Free some storage and retry.",
      );
      return false;
    }
  }
  return (
    <div className="ax-page">
      <PageTitle>
        <button className="ax-btn primary" onClick={() => setOpen(!open)}>
          {open ? "Close form" : "New request"}
        </button>
      </PageTitle>
      <p className="ax-caption">
        Device-local requests · Records are saved for this workspace in this
        browser. They are not sent to a service desk.
      </p>
      {error && <State title="Save failed">{error}</State>}
      {open && (
        <form
          className="ax-panel ax-form"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const val = (k: string) => String(data.get(k) || "").trim();
            if (!val("title")) return;
            const row = {
              id: crypto.randomUUID(),
              name: val("title"),
              type: val("type"),
              status: "Open",
              asset: val("asset"),
              priority: val("priority"),
              summary: val("summary"),
              date: new Date().toISOString(),
            };
            if (save([row, ...rows])) setOpen(false);
          }}
        >
          <h2>New local request</h2>
          <label>
            Title
            <input name="title" required className="ax-control" />
          </label>
          <label>
            Asset or resource
            <input name="asset" className="ax-control" />
          </label>
          <label>
            Request type
            <select name="type">
              {[
                "Equipment anomaly",
                "Engineering change",
                "Compliance",
                "Maintenance",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select name="priority">
              <option>Normal</option>
              <option>High</option>
              <option>Critical</option>
            </select>
          </label>
          <label>
            Details
            <textarea name="summary" rows={3} />
          </label>
          <button className="ax-btn primary">Save request</button>
        </form>
      )}
      <RecordBrowser
        rows={rows}
        empty="No local requests yet"
        inspect={(r) => (
          <>
            <h2>{r.name}</h2>
            <Metadata
              fields={[
                ["Status", r.status],
                ["Priority", r.priority],
                ["Asset", r.asset || "Unspecified"],
                ["Created", new Date(r.date).toLocaleString()],
              ]}
            />
            <p>{r.summary}</p>
            <button
              className="ax-btn"
              onClick={() =>
                save(
                  rows.map((x) =>
                    x.id === r.id
                      ? {
                          ...x,
                          status: r.status === "Open" ? "Resolved" : "Open",
                        }
                      : x,
                  ),
                )
              }
            >
              {r.status === "Open" ? "Resolve request" : "Reopen request"}
            </button>
          </>
        )}
      />
    </div>
  );
}
