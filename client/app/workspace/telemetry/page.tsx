"use client";
import Link from "next/link";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { AssetWorkspace } from "@/components/workspace/OperationsWorkspace";
import { PageTitle, State } from "@/components/workspace/ConsoleUI";
import { RecordBrowser, Metadata } from "@/components/workspace/RecordBrowser";
interface PlantAsset {
  id: string;
  tag: string;
  name: string;
  category: string;
  status: "Nominal" | "Monitoring" | "Calibrating";
  healthScore: number;
  metrics: {
    primaryLabel: string;
    primaryVal: string;
    secondaryLabel: string;
    secondaryVal: string;
    vibration: string;
    temperature: string;
  };
  pndRef: string;
  sopRef: string;
  copilotPrompt: string;
}

const PLANT_ASSETS: PlantAsset[] = [
  {
    id: "p-101a",
    tag: "P-101A",
    name: "Boiler Feedwater Centrifugal Pump",
    category: "Pumping System",
    status: "Nominal",
    healthScore: 99.4,
    metrics: {
      primaryLabel: "Discharge Pressure",
      primaryVal: "142.4 PSI",
      secondaryLabel: "Impeller Velocity",
      secondaryVal: "3,450 RPM",
      vibration: "1.8 mm/s RMS (Healthy)",
      temperature: "68.2°C bearing",
    },
    pndRef: "PND-4012 (Rev C)",
    sopRef: "SOP-8842 (Isolation)",
    copilotPrompt:
      "Analyze vibration harmonics and isolation sequence for pump P-101A",
  },
  {
    id: "c-302",
    tag: "C-302",
    name: "Synthesis Gas Compressor (Multi-Stage)",
    category: "Compression Loop",
    status: "Nominal",
    healthScore: 98.8,
    metrics: {
      primaryLabel: "Discharge Pressure",
      primaryVal: "48.6 bar",
      secondaryLabel: "Stage 2 Temp",
      secondaryVal: "92.4°C",
      vibration: "2.1 mm/s RMS (Healthy)",
      temperature: "92.4°C exhaust",
    },
    pndRef: "PND-1048 (Rev B)",
    sopRef: "SOP-2201 (Overhaul)",
    copilotPrompt:
      "Review compressor C-302 second stage discharge telemetry and trip limits",
  },
  {
    id: "e-204",
    tag: "E-204",
    name: "Shell & Tube Process Heat Exchanger",
    category: "Thermal Transfer",
    status: "Monitoring",
    healthScore: 96.2,
    metrics: {
      primaryLabel: "Thermal Differential (ΔT)",
      primaryVal: "34.2°C",
      secondaryLabel: "Process Flow",
      secondaryVal: "840 GPM",
      vibration: "0.4 mm/s RMS",
      temperature: "144.1°C tube inlet",
    },
    pndRef: "PND-2041 (Rev A)",
    sopRef: "SOP-3104 (Descaling)",
    copilotPrompt:
      "Verify chemical descaling interval and heat transfer efficiency for E-204",
  },
  {
    id: "pt-101",
    tag: "PT-101",
    name: "Differential Pressure Transmitter",
    category: "Instrumentation & Safety Loop",
    status: "Nominal",
    healthScore: 99.9,
    metrics: {
      primaryLabel: "Loop Signal",
      primaryVal: "14.2 mA",
      secondaryLabel: "Calibrated Range",
      secondaryVal: "0 - 200 mbar",
      vibration: "Nominal",
      temperature: "24.5°C ambient",
    },
    pndRef: "PND-4012 (Rev C)",
    sopRef: "ISA-TR84 Safety Loop",
    copilotPrompt:
      "Check PT-101 loop calibration certificate and SIL rating compliance",
  },
];
export default function Page() {
  const { identity } = useConsole();
  return identity.local ? (
    <PreviewTelemetry />
  ) : (
    <AssetWorkspace maintenance={false} />
  );
}

function PreviewTelemetry() {
  const { identity } = useConsole();
  const rows = identity.evaluation
    ? PLANT_ASSETS.map((r) => ({
        ...r,
        name: r.tag + " · " + r.name,
        type: r.category,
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
                  ["Source", "Evaluation fixture"],
                  [r.metrics.primaryLabel, r.metrics.primaryVal],
                  [r.metrics.secondaryLabel, r.metrics.secondaryVal],
                  ["Vibration", r.metrics.vibration],
                  ["Temperature", r.metrics.temperature],
                  ["Drawing", r.pndRef],
                  ["Procedure", r.sopRef],
                ]}
              />
              <Link
                className="ax-text-link"
                href={
                  "/workspace/assistant?q=" +
                  encodeURIComponent(r.copilotPrompt)
                }
              >
                Open question in Assistant →
              </Link>
            </>
          );
        }}
      />
    </div>
  );
}
