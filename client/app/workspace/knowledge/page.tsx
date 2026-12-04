"use client";
import KnowledgeExplorer from "@/components/workspace/KnowledgeExplorer";
import { useEffect, useState } from "react";
import { RecordBrowser, Metadata } from "@/components/workspace/RecordBrowser";
import { PageTitle, State } from "@/components/workspace/ConsoleUI";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { consoleRequest, gatewayNotice, message } from "@/lib/console-api";
import { scopedGateway } from "@/lib/console-registry";
import type { KnowledgePackageItem } from "@/lib/api";
const SAMPLE_PACKAGES: KnowledgePackageItem[] = [
  {
    okf_version: "1.0.0",
    package_urn: "urn:axios:pkg:cooling-water-101",
    title: "Cooling Water System P&ID & SOP",
    description:
      "Standard Operating Procedure and CAD P&ID specifications for Cooling Water Station 101.",
    version: "1.0.0",
    domain: "Industrial Operations",
    authors: ["Process Lead", "Safety Officer"],
    state: "PUBLISHED",
    tenant_id: "default_tenant",
    created_at: "",
    updated_at: "",
    metadata: { plant_section: "Station-101", compliance_level: "Tier-1" },
    documents: [
      {
        document_urn: "urn:axios:doc:sop-01",
        title: "Pump P-101A Startup SOP",
        category: "SOP",
        content:
          "Verify PT-101 pressure gauge reaches 150 PSI before engaging secondary suction valve VLV-302.",
        tags: ["cooling_water", "sop", "pump"],
        references: [],
        metadata: { page_count: 4 },
      },
    ],
    relationships: [],
  },
  {
    okf_version: "1.0.0",
    package_urn: "urn:axios:pkg:sys-arch-2026",
    title: "Distributed Architecture & Gateway Spec",
    description:
      "Core architectural specification for 12-phase Gateway routing and Knowledge Service.",
    version: "1.2.0",
    domain: "Engineering Standards",
    authors: ["Principal AI Architect"],
    state: "VALIDATED",
    tenant_id: "default_tenant",
    created_at: "",
    updated_at: "",
    metadata: {
      architecture: "Clean Architecture",
      resilience: "CircuitBreaker",
    },
    documents: [
      {
        document_urn: "urn:axios:doc:arch-01",
        title: "Clean Architecture Guidelines",
        category: "STANDARD",
        content:
          "Services isolate domain logic from external transport adapters and storage layers.",
        tags: ["architecture", "clean_code", "spec"],
        references: [],
        metadata: { section: "1.0 Core Principles" },
      },
    ],
    relationships: [],
  },
];

function PackageDetails({
  pkg,
  live,
  reload,
}: {
  pkg: KnowledgePackageItem;
  live: boolean;
  reload: () => void;
}) {
  const { identity } = useConsole();
  const [tab, setTab] = useState("Sources");
  const [logs, setLogs] = useState<Record<string, unknown>[] | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (tab !== "Audit" || !live) return;
    const c = new AbortController();
    consoleRequest<{ audit_trail: Record<string, unknown>[] }>(
      "knowledge/packages/audit?package_urn=" +
        encodeURIComponent(pkg.package_urn),
      { signal: c.signal },
    )
      .then((v) => {
        if (!c.signal.aborted) setLogs(v.audit_trail);
      })
      .catch((e) => {
        if (!c.signal.aborted) setMsg(message(e));
      });
    return () => c.abort();
  }, [pkg.package_urn, tab, live]);
  return (
    <>
      <h2>{pkg.title}</h2>
      <p>{pkg.description}</p>
      <Metadata
        fields={[
          ["Domain", pkg.domain],
          ["Version", pkg.version],
          ["Lifecycle", pkg.state],
          ["Authors", pkg.authors.join(", ")],
        ]}
      />
      <div className="ax-tabs">
        {["Sources", "Relations", "Audit"].map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Sources" ? (
        pkg.documents.map((d) => (
          <section key={d.document_urn}>
            <h3>{d.title}</h3>
            <small>{d.category}</small>
            <blockquote>{d.content}</blockquote>
          </section>
        ))
      ) : tab === "Relations" ? (
        pkg.relationships.length ? (
          pkg.relationships.map((r, i) => (
            <p key={i}>
              {r.source_urn} → {r.relationship_type} → {r.target_urn}
            </p>
          ))
        ) : (
          <p>No relationships recorded for this package.</p>
        )
      ) : (
        <p>
          {live
            ? logs === null
              ? "Loading audit trail…"
              : logs.length
                ? logs
                    .map((l) =>
                      Object.values(l)
                        .filter((v) => typeof v === "string")
                        .join(" · "),
                    )
                    .join("\n")
                : "No audit events returned."
            : "Audit history requires the live knowledge service."}
        </p>
      )}
      {live && (
        <form
          className="ax-toolbar"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const target = new FormData(e.currentTarget).get("state");
            if (!confirm("Change this package to " + target + "?")) return;
            setBusy(true);
            try {
              await consoleRequest(
                "knowledge/packages/lifecycle?package_urn=" +
                  encodeURIComponent(pkg.package_urn),
                {
                  method: "POST",
                  body: JSON.stringify({
                    target_state: target,
                    performed_by: identity.subject,
                  }),
                },
              );
              setMsg("Lifecycle updated.");
              reload();
            } catch (e) {
              setMsg(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <select aria-label="Target lifecycle" name="state">
            {["VALIDATED", "PUBLISHED", "DEPRECATED", "ARCHIVED"]
              .filter((s) => s !== pkg.state)
              .map((s) => (
                <option key={s}>{s}</option>
              ))}
          </select>
          <button disabled={busy} className="ax-btn">
            Update lifecycle
          </button>
        </form>
      )}
      {msg && <p role="status">{msg}</p>}
    </>
  );
}
export default function Knowledge() {
  const { identity } = useConsole();
  const packagesAllowed = !identity.applications || identity.applications.includes("knowledge");
  const live = packagesAllowed && !identity.evaluation && scopedGateway;
  const showGraph = !identity.local && scopedGateway &&
    (!identity.applications || identity.applications.includes("documents"));
  const [pkgs, setPkgs] = useState<KnowledgePackageItem[]>(
    identity.evaluation ? SAMPLE_PACKAGES : [],
  );
  const [error, setError] = useState("");
  const [version, refresh] = useState(0);
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!live) return;
    const c = new AbortController();
    consoleRequest<{ packages: KnowledgePackageItem[] }>("knowledge/search", {
      method: "POST",
      body: JSON.stringify({ limit: 50 }),
      signal: c.signal,
    })
      .then((v) => {
        if (!c.signal.aborted) {
          setPkgs(v.packages);
          setError("");
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      });
    return () => c.abort();
  }, [live, version]);
  return (
    <div className="ax-page">
      <PageTitle>
        {live && (
          <button className="ax-btn primary" onClick={() => setForm(!form)}>
            Import OKF package
          </button>
        )}
      </PageTitle>
      {showGraph && <KnowledgeExplorer key={identity.scope} />}
      {!live && (identity.local || !scopedGateway) && (
        <p className="ax-caption">
          {identity.evaluation
            ? "Evaluation preview · Sample packages and source records."
            : gatewayNotice}
        </p>
      )}
      {error && (
        <State title="Knowledge service">
          {error} <button onClick={() => refresh((v) => v + 1)}>Retry</button>
        </State>
      )}
      {form && (
        <form
          className="ax-panel ax-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const raw = String(new FormData(e.currentTarget).get("json"));
            setBusy(true);
            try {
              const payload = JSON.parse(raw);
              await consoleRequest("knowledge/import", {
                method: "POST",
                body: JSON.stringify(payload),
              });
              setForm(false);
              refresh((v) => v + 1);
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            OKF package JSON
            <textarea required name="json" rows={5} />
          </label>
          <button className="ax-btn" disabled={busy}>
            Import package
          </button>
        </form>
      )}
      {(live || identity.local) && <RecordBrowser
        rows={pkgs.map((pkg) => ({
          id: pkg.package_urn,
          name: pkg.title,
          type: pkg.domain,
          status: pkg.state,
          pkg,
        }))}
        typeLabel="Domain"
        inspect={(r) => (
          <PackageDetails
            key={r.id}
            pkg={r.pkg}
            live={live}
            reload={() => refresh((v) => v + 1)}
          />
        )}
      />}
    </div>
  );
}
