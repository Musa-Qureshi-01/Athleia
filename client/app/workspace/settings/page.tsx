"use client";
import { useState, useEffect } from "react";
import { consoleRequest, message } from "@/lib/api";
import Link from "next/link";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { PageTitle } from "@/components/workspace/ConsoleUI";
import { Metadata } from "@/components/workspace/RecordBrowser";
import { evaluationWorkspaceLabel } from "@/lib/evaluation";

export default function Settings() {
  const { identity, prefs, update } = useConsole();
  const [preferences, setPreferences] = useState<Record<string, unknown>>({});
  const [locale, setLocale] = useState("");
  const [status, setStatus] = useState("");
  const [invitation, setInvitation] = useState("");

  useEffect(() => {
    if (!identity.evaluation || identity.local) return;
    const c = new AbortController();
    consoleRequest<{ preferences: Record<string, unknown> }>("account/preferences", {
      signal: c.signal,
    })
      .then(({ preferences: p }) => {
        setPreferences(p);
        setLocale(typeof p.locale === "string" ? p.locale : "");
      })
      .catch((e) => {
        if (!c.signal.aborted) setStatus(message(e));
      });
    return () => c.abort();
  }, [identity]);

  return (
    <div className="ax-page">
      <PageTitle />
      <div className="ax-split">
        <section className="ax-panel">
          <h2>Console preferences</h2>
          <p>Preferences apply to this identity and workspace on this device.</p>
          {[
            {
              key: "compact" as const,
              title: "Compact tables",
              desc: "Reduce the vertical space between records.",
            },
            {
              key: "dark" as const,
              title: "Dark appearance",
              desc: "Use dark surfaces throughout the console.",
            },
          ].map((s) => (
            <label className="ax-setting" key={s.key}>
              <span>
                <strong>{s.title}</strong>
                <small>{s.desc}</small>
              </span>
              <input
                type="checkbox"
                checked={prefs[s.key]}
                onChange={(e) => update((p) => ({ ...p, [s.key]: e.target.checked }))}
              />
            </label>
          ))}
        </section>

        <section className="ax-panel">
          <h2>Account &amp; Workspace</h2>
          <Metadata
            fields={[
              ["Account", identity.name],
              ["Workspace", evaluationWorkspaceLabel(identity)],
              [
                "Session",
                identity.local ? "Evaluation" : identity.evaluation ? "Personal" : "Organizational",
              ],
            ]}
          />
          {identity.evaluation && !identity.local ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await consoleRequest("account/preferences", {
                    method: "PUT",
                    body: JSON.stringify({ ...preferences, locale }),
                  });
                  setStatus("Saved.");
                } catch (err) {
                  setStatus(message(err));
                }
              }}
              style={{ marginTop: "0.75rem" }}
            >
              <label>
                Preferred language
                <input value={locale} maxLength={64} onChange={(e) => setLocale(e.target.value)} />
              </label>
              <button className="ax-btn">Save account preference</button>
              <p>Queries remaining: {identity.allowance ?? "Unavailable"}</p>
            </form>
          ) : (
            !identity.local && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const r = await consoleRequest<{ tenant_id: string }>(
                      "organizations/invitations/accept",
                      { method: "POST", body: JSON.stringify({ token: invitation }) },
                    );
                    sessionStorage.setItem("axios.tenant", r.tenant_id);
                    location.reload();
                  } catch (err) {
                    setStatus(message(err));
                  }
                }}
                style={{ marginTop: "0.75rem" }}
              >
                <label>
                  Invitation token
                  <input required value={invitation} onChange={(e) => setInvitation(e.target.value)} />
                </label>
                <button className="ax-btn">Join organization</button>
              </form>
            )
          )}
          {status && <p role="status">{status}</p>}
          <div style={{ display: "grid", gap: "0.4rem", marginTop: "0.75rem" }}>
            <Link className="ax-text-link" href="/workspace/profile">
              Open Profile &amp; Contact →
            </Link>
            {identity.admin && (
              <Link className="ax-text-link" href="/workspace/admin">
                Manage organization access →
              </Link>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
