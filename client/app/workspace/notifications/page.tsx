"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageTitle, State } from "@/components/workspace/ConsoleUI";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { consoleRequest, message } from "@/lib/api";

const TYPES = {
  ingestion: "Document indexing",
  compliance: "Compliance assessments",
  maintenance: "Maintenance flags",
  approval: "Workflow approvals",
  integration: "Integration failures",
  membership: "Organization membership",
  assignment: "Issue assignments",
  ticket_status: "Issue status changes",
};
type Kind = keyof typeof TYPES;
type Notice = {
  id: string;
  title: string;
  kind: Kind;
  severity: string;
  href: string;
  delivered_at: string;
  read_at: string | null;
  email_state: keyof typeof DELIVERY | null;
  email_attempts: number | null;
};
const DELIVERY = {
  queued: "Queued",
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
  cancelled: "Cancelled",
};
export default function NotificationCenter() {
  const { identity } = useConsole();
  const [items, setItems] = useState<Notice[]>();
  const [unread, setUnread] = useState(0);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [muted, setMuted] = useState<Kind[]>();
  const [email, setEmail] = useState(false);
  const [emailAvailable, setEmailAvailable] = useState(false);
  const [generation, refresh] = useState(0);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (identity.local) return;
    const controller = new AbortController();
    Promise.all([
      consoleRequest<{ notifications: Notice[]; unread: number }>(
        "notifications?unread=" + onlyUnread,
        { signal: controller.signal },
      ),
      consoleRequest<{
        muted: Kind[];
        email_enabled: boolean;
        email_available: boolean;
      }>("notifications/preferences", { signal: controller.signal }),
    ])
      .then(([inbox, prefs]) => {
        if (!controller.signal.aborted) {
          setItems(inbox.notifications);
          setUnread(inbox.unread);
          setMuted(prefs.muted);
          setEmail(prefs.email_enabled);
          setEmailAvailable(prefs.email_available);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setStatus(message(error));
      });
    return () => controller.abort();
  }, [identity.local, onlyUnread, generation]);
  async function change(path: string, method: string, body?: object) {
    if (busy) return;
    setBusy(true);
    try {
      await consoleRequest(path, {
        method,
        body: body ? JSON.stringify(body) : undefined,
      });
      setStatus(path.endsWith("preferences") ? "Preferences saved." : "");
      refresh((n) => n + 1);
      window.dispatchEvent(new Event("axios-notifications-changed"));
    } catch (error) {
      setStatus(message(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ax-page">
      <PageTitle description="Review activity delivered to you in this workspace." />
      {identity.local ? (
        <State title="Notifications preview">
          Workspace notifications appear when connected services produce an
          authorized event.
        </State>
      ) : (
        <div className="ax-split">
          <section className="ax-panel ax-form">
            <div className="ax-toolbar">
              <h2>Inbox · {unread} unread</h2>
              <label>
                <input
                  type="checkbox"
                  checked={onlyUnread}
                  onChange={(event) => setOnlyUnread(event.target.checked)}
                />{" "}
                Unread only
              </label>
              <button
                className="ax-btn"
                disabled={busy || !unread}
                onClick={() => void change("notifications/read-all", "POST")}
              >
                Mark all read
              </button>
            </div>
            {status && <p role="status">{status}</p>}
            {!items && !status && <p role="status">Loading notifications…</p>}
            {items?.length === 0 && (
              <p>
                {onlyUnread
                  ? "No unread notifications."
                  : "No notifications yet."}
              </p>
            )}
            {items?.map((item) => (
              <article key={item.id} className="ax-panel">
                <h3>
                  <Link href={item.href}>{item.title}</Link>
                </h3>
                <p>
                  {item.severity} · In-app ·{" "}
                  {new Date(item.delivered_at).toLocaleString()}
                </p>
                {item.email_state && (
                  <p>
                    Email · {DELIVERY[item.email_state]}
                    {item.email_attempts
                      ? ` · Attempts ${item.email_attempts}`
                      : ""}
                  </p>
                )}
                {item.read_at ? (
                  <small>Read {new Date(item.read_at).toLocaleString()}</small>
                ) : (
                  <button
                    className="ax-btn"
                    disabled={busy}
                    onClick={() =>
                      void change("notifications/" + item.id + "/read", "PATCH")
                    }
                  >
                    Mark read
                  </button>
                )}
              </article>
            ))}
          </section>
          <section className="ax-panel">
            <h2>Notification preferences</h2>
            <p>Choose which events appear in your in-app inbox.</p>
            {muted && (
              <form
                className="ax-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void change("notifications/preferences", "PUT", {
                    muted,
                    email_enabled: emailAvailable ? email : undefined,
                  });
                }}
              >
                {Object.entries(TYPES).map(([key, title]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={!muted.includes(key as Kind)}
                      onChange={(event) =>
                        setMuted(
                          event.target.checked
                            ? muted.filter((item) => item !== key)
                            : [...muted, key as Kind],
                        )
                      }
                    />{" "}
                    {title}
                  </label>
                ))}
                {emailAvailable ? (
                  <label>
                    <input
                      type="checkbox"
                      checked={email}
                      onChange={(event) => setEmail(event.target.checked)}
                    />{" "}
                    Email me when I have a new notification
                  </label>
                ) : (
                  <p>Email delivery is unavailable in this installation.</p>
                )}
                <button className="ax-btn primary" disabled={busy}>
                  Save preferences
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
