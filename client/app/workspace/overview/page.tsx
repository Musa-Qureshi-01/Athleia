"use client";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useConsole } from "@/components/workspace/ConsoleContext";
import {
  AppRow,
  PageTitle,
  SectionTitle,
  resources,
} from "@/components/workspace/ConsoleUI";
import { Metadata } from "@/components/workspace/RecordBrowser";
import { entryById } from "@/lib/console-registry";
import { evaluationWorkspaceLabel } from "@/lib/evaluation";
import { readCompanyProfile } from "@/lib/profiles";

export default function Overview() {
  const { identity, available, prefs } = useConsole();
  const docs = resources(identity);
  const company = readCompanyProfile(identity.workspace);
  const appCount = available.filter((e) => e.category !== "Console").length;
  const featured = ["search", "assistant", "documents", "intelligence"]
    .map((id) => available.find((e) => e.id === id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  return (
    <div className="ax-page">
      <PageTitle
        description={
          "Knowledge inventory, capabilities, and account context for " +
          evaluationWorkspaceLabel(identity) +
          "."
        }
      />

      <div className="ax-kpi-grid">
        <div className="ax-kpi-card">
          <small>Workspace</small>
          <strong style={{ fontSize: 16 }}>{evaluationWorkspaceLabel(identity)}</strong>
          <span className="ax-badge">
            {identity.evaluation ? "Evaluation" : identity.admin ? "Organizational · Admin" : "Organizational"}
          </span>
        </div>
        <div className="ax-kpi-card">
          <small>Enabled Applications</small>
          <strong>{appCount}</strong>
          <span>Across discovery, AI &amp; operations</span>
        </div>
        <div className="ax-kpi-card">
          <small>Query Allowance</small>
          <strong>{identity.allowance !== undefined ? identity.allowance.toLocaleString() : "—"}</strong>
          <span>Remaining in current window</span>
        </div>
        <div className="ax-kpi-card">
          <small>Session Documents</small>
          <strong>{docs.length}</strong>
          <span>{docs.length ? "Ready for search & reasoning" : "Upload in Document Intelligence"}</span>
        </div>
      </div>

      <div className="ax-split">
        <div className="ax-stack">
          <section className="ax-panel">
            <SectionTitle
              title="Core capabilities"
              href="/workspace/apps"
              label="All applications"
            />
            <div className="ax-quick-grid">
              {featured.map((item) => (
                <Link key={item.id} href={item.href} className="ax-quick-card">
                  <span className="ax-symbol" style={{ width: 32, height: 32 }}>
                    <item.icon size={16} />
                  </span>
                  <span style={{ display: "grid", gap: 2 }}>
                    <strong style={{ fontSize: 13 }}>{item.title}</strong>
                    <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      {item.description}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>

          <section className="ax-panel">
            <SectionTitle
              title="Knowledge inventory"
              href={entryById.documents.href}
              label="Open library"
            />
            <div className="ax-meta-rows">
              <div className="ax-meta-row">
                <span>Corpus</span>
                <strong>
                  {identity.evaluation
                    ? "Evaluation samples and session files"
                    : "Organizational workspace corpus"}
                </strong>
              </div>
              <div className="ax-meta-row">
                <span>Documents in this tab</span>
                <strong>{docs.length}</strong>
              </div>
              <div className="ax-meta-row">
                <span>Ingestion</span>
                <strong>
                  {identity.evaluation
                    ? "Disabled in Evaluation"
                    : "Active · tracked per upload receipt"}
                </strong>
              </div>
            </div>
          </section>

          <section className="ax-panel">
            <SectionTitle
              title="Library resources"
              href={entryById.documents.href}
              label="Upload document"
            />
            <div className="ax-list">
              {docs.length ? (
                docs.slice(0, 5).map((e) => <AppRow key={e.id} entry={e} />)
              ) : (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <p className="ax-caption" style={{ margin: 0 }}>
                    No documents loaded in this browser tab yet.
                  </p>
                  <Link className="ax-btn" href={entryById.documents.href}>
                    Open Document Intelligence <ArrowUpRight size={14} />
                  </Link>
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="ax-stack">
          <section className="ax-panel">
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
              <div className="ax-logo-box">
                {company.logoUrl ? (
                  <img src={company.logoUrl} alt={company.companyName} />
                ) : (
                  (company.companyName || "A").slice(0, 2).toUpperCase()
                )}
              </div>
              <div>
                <h2 style={{ margin: 0 }}>{company.companyName}</h2>
                <span className="ax-caption">{company.industry}</span>
              </div>
            </div>
            <div className="ax-meta-rows">
              <div className="ax-meta-row">
                <span>Account</span>
                <strong>{identity.name}</strong>
              </div>
              <div className="ax-meta-row">
                <span>Access</span>
                <strong>{identity.evaluation ? "Evaluation" : "Organizational"}</strong>
              </div>
              <div className="ax-meta-row">
                <span>Support</span>
                <strong>{company.supportEmail}</strong>
              </div>
              <div className="ax-meta-row">
                <span>Founder / Admin</span>
                <strong>{company.founderEmail}</strong>
              </div>
            </div>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 16 }}>
              <Link className="ax-text-link" href="/workspace/profile">
                Profile &amp; Contact →
              </Link>
              {identity.admin && (
                <Link className="ax-text-link" href="/workspace/admin">
                  Organization &amp; Access →
                </Link>
              )}
            </div>
          </section>

          <section className="ax-panel">
            <h2>Recent activity</h2>
            <p>
              {prefs.recent.length
                ? `You have ${prefs.recent.length} recent workspace item(s) recorded.`
                : "Your navigation history starts when you open an application."}
            </p>
            <Link className="ax-text-link" href="/workspace/recent">
              View recent activity →
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
