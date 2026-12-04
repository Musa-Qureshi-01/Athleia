"use client";
import Link from "next/link";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { PageTitle, State } from "@/components/workspace/ConsoleUI";
import { RecordBrowser, Metadata } from "@/components/workspace/RecordBrowser";
interface ActiveInvestigation {
  id: string;
  tag: string;
  title: string;
  module: "assistant" | "compliance" | "maintenance" | "search";
  moduleLabel: string;
  status: "Verified" | "Grounded" | "In Review" | "Nominal";
  statusColor: string;
  target: string;
  priority: "High" | "Medium" | "Low";
  updatedAt: string;
  href: string;
}

const INVESTIGATIONS: ActiveInvestigation[] = [
  {
    id: "inv-001",
    tag: "COP-410",
    title: "High-pressure boiler feedwater pump P-101A isolation procedure",
    module: "assistant",
    moduleLabel: "Workforce Copilot",
    status: "Grounded",
    statusColor: "text-blue-600 bg-blue-500/10 border-blue-500/20",
    target: "PND-4012 / SOP-8842",
    priority: "High",
    updatedAt: "14m ago",
    href: "/workspace/assistant?prompt=isolation%20procedure%20for%20pump%20P-101A",
  },
  {
    id: "inv-002",
    tag: "ISO-45001",
    title:
      "Quarterly chemical storage & emergency shutoff valve compliance audit",
    module: "compliance",
    moduleLabel: "Compliance Core",
    status: "Verified",
    statusColor: "text-emerald-600 bg-emerald-500/10 border-emerald-500/20",
    target: "OSHA 1910.119 / ISO 45001",
    priority: "High",
    updatedAt: "38m ago",
    href: "/workspace/compliance",
  },
  {
    id: "inv-003",
    tag: "TEL-302",
    title: "Turbine Compressor C-302 bearing vibration frequency harmonics",
    module: "maintenance",
    moduleLabel: "Predictive Maintenance",
    status: "Nominal",
    statusColor: "text-purple-600 bg-purple-500/10 border-purple-500/20",
    target: "Telemetry Loop C-302",
    priority: "Medium",
    updatedAt: "1h ago",
    href: "/workspace/maintenance",
  },
  {
    id: "inv-004",
    tag: "SOP-8842",
    title:
      "Reciprocal Rank Fusion hybrid retrieval on high-pressure steam valves",
    module: "search",
    moduleLabel: "Hybrid Search",
    status: "Verified",
    statusColor: "text-emerald-600 bg-emerald-500/10 border-emerald-500/20",
    target: "6 indexed passages",
    priority: "Medium",
    updatedAt: "3h ago",
    href: "/workspace/search?q=high-pressure%20steam%20valves",
  },
  {
    id: "inv-005",
    tag: "SOP-3104",
    title: "Heat Exchanger E-204 shell-side chemical descaling flush protocol",
    module: "assistant",
    moduleLabel: "Workforce Copilot",
    status: "Grounded",
    statusColor: "text-blue-600 bg-blue-500/10 border-blue-500/20",
    target: "PND-2041 / SOP-3104",
    priority: "Medium",
    updatedAt: "4h ago",
    href: "/workspace/assistant?prompt=descaling%20procedure%20for%20E-204",
  },
  {
    id: "inv-006",
    tag: "CAL-101",
    title: "Differential pressure transmitter PT-101 4-20mA calibration audit",
    module: "compliance",
    moduleLabel: "Compliance Core",
    status: "Verified",
    statusColor: "text-emerald-600 bg-emerald-500/10 border-emerald-500/20",
    target: "ISA 5.1 / ISA-TR84",
    priority: "Low",
    updatedAt: "6h ago",
    href: "/workspace/compliance",
  },
  {
    id: "inv-007",
    tag: "MTBF-900",
    title:
      "Centrifugal pump bearing wear analysis & MTBF predictive lifespan model",
    module: "maintenance",
    moduleLabel: "Predictive Maintenance",
    status: "In Review",
    statusColor: "text-amber-600 bg-amber-500/10 border-amber-500/20",
    target: "Asset Fleet Group A",
    priority: "High",
    updatedAt: "8h ago",
    href: "/workspace/maintenance",
  },
  {
    id: "inv-008",
    tag: "ING-202",
    title:
      "OCR table structure extraction for engineering valve schedule spec sheets",
    module: "search",
    moduleLabel: "Ingestion Core",
    status: "Verified",
    statusColor: "text-emerald-600 bg-emerald-500/10 border-emerald-500/20",
    target: "Doc: Valve-Schedule-Rev4.pdf",
    priority: "Low",
    updatedAt: "12h ago",
    href: "/workspace/documents",
  },
];
export default function Page() {
  const { identity } = useConsole();
  const rows = identity.evaluation
    ? INVESTIGATIONS.map((r) => ({
        ...r,
        name: r.title,
        type: r.moduleLabel,
        status: r.status,
        record: r,
      }))
    : [];
  return (
    <div className="ax-page">
      <PageTitle />
      <State
        title={
          identity.evaluation
            ? "Evaluation preview"
            : "Live records unavailable"
        }
      >
        {identity.evaluation
          ? "These sample records illustrate the workflow."
          : "No authorized record feed is configured for this application."}
      </State>
      <RecordBrowser
        rows={rows}
        inspect={(row) => {
          const r = row.record;
          return (
            <>
              <h2>{row.name}</h2>
              <Metadata
                fields={[
                  ["Reference", r.tag],
                  ["Target", r.target],
                  ["Priority", r.priority],
                  ["Source", "Evaluation fixture"],
                ]}
              />
              <Link className="ax-text-link" href={r.href}>
                Open related application →
              </Link>
            </>
          );
        }}
      />
    </div>
  );
}
