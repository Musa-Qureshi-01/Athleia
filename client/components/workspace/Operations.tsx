"use client";
import { useEffect, useState } from "react";
import { useConsole } from "./ConsoleContext";
import { PageTitle, State } from "./ConsoleUI";
import { RecordBrowser, Metadata, type RecordRow } from "./RecordBrowser";
import { consoleRequest, gatewayNotice, message } from "@/lib/console-api";
import { scopedGateway } from "@/lib/console-registry";
import type { ComplianceFindingItem, MaintenanceFindingItem } from "@/lib/api";
type Finding = MaintenanceFindingItem | ComplianceFindingItem;
type FindingRow = RecordRow & {
  reference: string;
  action: string;
  evidence: Finding["evidence"];
};
const previewRule = {
  rule_id: "EVAL-01",
  title: "Procedure owner",
  category: "Document control",
  severity: "MEDIUM",
  description: "Identify the owner responsible for reviewing an operating procedure.",
};
const sampleFindings = {
  maintenance: {
    id: "EVAL-M01",
    name: "Cooling water pump P-101A",
    type: "Inspection follow-up",
    status: "MEDIUM",
    reference: "P-101A",
    action: "Review the inspection notes and verify the reported trend.",
    evidence: [{ verbatim_quote: "The evaluation inspection log records three consecutive readings above the prior baseline.", section_path: "Example inspection log" }],
  },
  compliance: {
    id: "EVAL-C01",
    name: "Procedure owner missing",
    type: previewRule.category,
    status: previewRule.severity,
    reference: previewRule.rule_id,
    action: "Assign a document owner before the next review.",
    evidence: [{ verbatim_quote: "The owner field in the evaluation procedure is blank.", section_path: "Example procedure details" }],
  },
};
export function Operations({ kind }: { kind: "maintenance" | "compliance" }) {
  const { identity } = useConsole();
  const maintenance = kind === "maintenance",
    live = !identity.local && scopedGateway;
  const canRun = live && identity.permissions.includes(kind + ".run");
  const [tab, setTab] = useState("Findings");
  const [attempt, retry] = useState(0);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [rules, setRules] = useState<Record<string, unknown>[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [scan, setScan] = useState(false);
  const [receipt, setReceipt] = useState("");
  useEffect(() => {
    if (!live || tab === "Run analysis") return;
    const c = new AbortController();
    async function load() {
      setLoading(true);
      setStatus("");
      try {
        if (tab === "Rules") {
          const r = await consoleRequest<{ rules: Record<string, unknown>[] }>(
            "compliance/rules",
            { signal: c.signal },
          );
          if (!c.signal.aborted) setRules(r.rules);
        } else {
          const r = await consoleRequest<{ findings: Finding[] }>(
            kind + "/findings",
            { signal: c.signal },
          );
          if (!c.signal.aborted) setFindings(r.findings);
        }
      } catch (e) {
        if (!c.signal.aborted) {
          setStatus(message(e));
          setFindings([]);
          setRules([]);
        }
      } finally {
        if (!c.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => c.abort();
  }, [kind, live, attempt, tab]);
  const rows: FindingRow[] = identity.local ? [sampleFindings[kind]] : findings.map((f) => ({
    id: f.finding_id,
    name: "asset_name" in f ? f.asset_name : f.title,
    type: "equipment_id" in f ? f.failure_category : f.rule_category,
    status: "estimated_priority" in f ? f.estimated_priority : f.severity,
    reference: "equipment_id" in f ? f.equipment_id : f.policy_reference,
    action: "recommended_action" in f ? f.recommended_action : f.recommendation,
    evidence: f.evidence,
  }));
  return (
    <div className="ax-page">
      <PageTitle />
      <div className="ax-tabs">
        {["Findings", ...(!maintenance ? ["Rules"] : []), "Run analysis"].map(
          (t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ),
        )}
      </div>
      {!live && (
        <State
          title={
            identity.local ? "Sample findings" : identity.evaluation
              ? "Live analysis unavailable in this workspace"
              : "Operational data unavailable"
          }
        >
          {identity.local ? "Inspect example findings and evidence. Running a live analysis requires an authorized workspace." : identity.evaluation
            ? "Review the workflow here. Running an analysis requires a connected, authorized service."
            : gatewayNotice}
        </State>
      )}
      {status && (
        <State title="Unable to load records">
          {status}{" "}
          <button className="ax-text-link" onClick={() => retry(attempt + 1)}>
            Retry
          </button>
        </State>
      )}
      {loading ? (
        <p role="status">Loading records…</p>
      ) : tab === "Findings" ? (
        <RecordBrowser
          rows={rows}
          typeLabel="Category"
          statusLabel="Severity"
          empty={live ? "No findings returned" : "No live findings to display"}
          inspect={(r) => (
            <>
              <h2>{r.name}</h2>
              <Metadata
                fields={[
                  ["Finding", r.id],
                  ["Severity", r.status],
                  ["Reference", r.reference],
                ]}
              />
              <h3>Recommended action</h3>
              <p>{r.action}</p>
              <h3>Evidence</h3>
              {r.evidence.map((entry, index) => (
                <blockquote key={index}>
                  {entry.verbatim_quote}
                  <small>{entry.section_path}</small>
                </blockquote>
              ))}
            </>
          )}
        />
      ) : tab === "Rules" ? (
        <RecordBrowser
          rows={(identity.local ? [previewRule] as Record<string, unknown>[] : rules).map((r, i) => ({
            id: String(r.rule_id ?? i),
            name: String(r.title ?? r.name ?? r.rule_id),
            type: String(r.category ?? "Rule"),
            status: String(r.severity ?? "Unspecified"),
            r,
          }))}
          inspect={(row) => (
            <>
              <h2>{row.name}</h2>
              <p>{String(row.r.description ?? "No description provided.")}</p>
            </>
          )}
        />
      ) : (
        <form
          className="ax-panel ax-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!canRun || scan) return;
            const fd = new FormData(e.currentTarget);
            const id = String(fd.get("id")).trim(),
              content = String(fd.get("content")).trim();
            if (!id || !content) return;
            setScan(true);
            setReceipt("");
            try {
              const data = await consoleRequest<Record<string, unknown>>(
                kind + (maintenance ? "/analyze" : "/scan"),
                {
                  method: "POST",
                  body: JSON.stringify(
                    maintenance
                      ? { equipment_id: id, raw_content: content }
                      : { document_id: id, content, metadata: {} },
                  ),
                },
              );
              setReceipt(
                "Analysis completed. Reference " +
                  String(data.finding_id ?? data.scan_id ?? id),
              );
              retry(attempt + 1);
            } catch (error) {
              setReceipt(message(error));
            } finally {
              setScan(false);
            }
          }}
        >
          <h2>
            {maintenance ? "Analyze equipment evidence" : "Scan a document"}
          </h2>
          <label>
            {maintenance ? "Equipment ID" : "Document ID"}
            <input required name="id" className="ax-control" />
          </label>
          <label>
            Source evidence
            <textarea name="content" rows={4} required />
          </label>
          <button className="ax-btn primary" disabled={!canRun || scan}>
            {scan ? "Running…" : "Run analysis"}
          </button>
          {receipt && <p role="status">{receipt}</p>}
        </form>
      )}
    </div>
  );
}
