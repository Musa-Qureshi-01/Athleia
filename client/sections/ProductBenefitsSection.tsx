"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Search,
  FileText,
  ChevronRight,
  GitBranch,
  Wrench,
  ShieldCheck,
  Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";

type CapabilityId = "discover" | "understand" | "operate";

interface CapabilityTab {
  id: CapabilityId;
  shortLabel: string;
  title: string;
  summary: string;
  ctaLabel: string;
  ctaHref: string;
}

const CAPABILITIES: CapabilityTab[] = [
  {
    id: "discover",
    shortLabel: "Discover",
    title: "Knowledge Discovery",
    summary:
      "Locate exact technical procedures, equipment specifications, and engineering revisions across fragmented repositories with hybrid semantic and keyword retrieval.",
    ctaLabel: "Explore Knowledge Discovery",
    ctaHref: "/products/ingestion-pipeline",
  },
  {
    id: "understand",
    shortLabel: "Understand",
    title: "Grounded Intelligence",
    summary:
      "Ask complex operational questions and receive concise answers anchored directly in organizational documents, with inspectable inline citations.",
    ctaLabel: "Explore Workforce Copilot",
    ctaHref: "/products/workforce-copilot",
  },
  {
    id: "operate",
    shortLabel: "Operate",
    title: "Operational Intelligence",
    summary:
      "Connect industrial assets with their engineering drawings, maintenance history, and safety procedures in one unified operational context.",
    ctaLabel: "Explore Operational Context",
    ctaHref: "/platform",
  },
];

// ── 1. Knowledge Discovery Data (Illustrative) ───────────────────────────────
const DISCOVERY_PRESETS = [
  {
    id: "pump-relief",
    query: "boiler feed pump P-101A relief valve threshold and isolation steps",
    results: [
      {
        doc: "SOP-804_Boiler_Maintenance_Rev3.pdf",
        section: "Section 3.2 · Hydrostatic Testing",
        page: "Page 14",
        before: "Annual hydrostatic test threshold requires relief valves to crack at ",
        highlight: "1.1x design MAWP",
        after: " before unit startup.",
        tag: "SOP Spec",
      },
      {
        doc: "PND-4012_PUMP_STATION_PID.pdf",
        section: "Cooling Water Station 101 · Isolation",
        page: "Page 1",
        before: "Centrifugal Pump ",
        highlight: "P-101A",
        after: " is isolated via boundary Valve VLV-302 and monitored by PT-101.",
        tag: "P&ID Drawing",
      },
      {
        doc: "ECO-8842_Steam_Valve_Calibration.md",
        section: "Revision Notes · Rack 3B",
        page: "Page 2",
        before: "Verify 4–20mA positioner loop calibration and ",
        highlight: "seal oil pressure",
        after: " prior to restart.",
        tag: "Change Order",
      },
    ],
  },
  {
    id: "compressor-align",
    query: "turbine compressor C-302 shaft alignment tolerance and inspection log",
    results: [
      {
        doc: "C302_Compressor_OEM_Manual.pdf",
        section: "Section 4.1 · Coupling Alignment",
        page: "Page 28",
        before: "Maximum allowable radial offset at operating temperature is ",
        highlight: "0.05 mm",
        after: " across drive coupling.",
        tag: "OEM Manual",
      },
      {
        doc: "Q3_Rotating_Equipment_Log.md",
        section: "Night Shift Inspection · Unit 3",
        page: "Entry #412",
        before: "Bearing housing inspection on ",
        highlight: "C-302",
        after: " logged normal oil temperature; coupling re-check scheduled.",
        tag: "Maintenance Log",
      },
    ],
  },
];

// ── 2. Grounded Intelligence Data (Illustrative) ─────────────────────────────
const CITATIONS = [
  {
    num: 1,
    doc: "SOP-804_Boiler_Maintenance_Rev3.pdf",
    location: "Page 14 · Section 3.2",
    excerpt:
      "Annual hydrostatic test threshold requires relief valves to crack at 1.1x design MAWP before unit startup. Verify gauge calibration prior to pressurization.",
  },
  {
    num: 2,
    doc: "PND-4012_PUMP_STATION_PID.pdf",
    location: "Page 1 · Isolation Boundary",
    excerpt:
      "Centrifugal Pump P-101A (Cooling Water Station 101) is monitored by Pressure Transmitter PT-101 (150 PSI nominal suction) and isolated at Valve VLV-302.",
  },
];

// ── 3. Operational Intelligence Data (Illustrative) ──────────────────────────
interface AssetNode {
  id: string;
  category: string;
  label: string;
  ref: string;
  summary: string;
  details: string[];
  icon: "doc" | "wrench" | "shield" | "activity";
}

const ASSET_NODES: AssetNode[] = [
  {
    id: "spec",
    category: "Engineering Spec",
    label: "PND-4012 Station P&ID",
    ref: "Rev E · Sheet 1",
    summary: "Defines suction line 6\"-CW-101-CS150, relief header routing, and instrumentation loop PT-101.",
    details: ["Nominal suction: 150 PSI", "Relief cracking: 1.1x MAWP", "Boundary valve: VLV-302"],
    icon: "doc",
  },
  {
    id: "maintenance",
    category: "Maintenance Record",
    label: "WO-4819 Gasket Signoff",
    ref: "Sep 14 · Completed",
    summary: "Relief valve 4B gasket replacement completed with zero pressure loss during post-repair hold test.",
    details: ["Kit P/N 992-B installed", "Hydrostatic check passed", "Next inspection: Q2"],
    icon: "wrench",
  },
  {
    id: "safety",
    category: "Safety Procedure",
    label: "SOP-P101A Isolation",
    ref: "LOTO · Mandatory",
    summary: "Step-by-step lock-out/tag-out sequence required before opening pump casing or relief manifold.",
    details: ["Close & lock VLV-302", "Verify zero energy on PT-101", "Supervisor sign-off required"],
    icon: "shield",
  },
  {
    id: "context",
    category: "Operational Context",
    label: "Cooling Water Station 101",
    ref: "Loop PT-101",
    summary: "Primary cooling water feed loop serving heat exchangers HX-104 and HX-105.",
    details: ["Standby unit: Pump P-101B", "DCS rack: 3B", "Shift handoff active"],
    icon: "activity",
  },
];

export function ProductBenefitsSection() {
  const [activeId, setActiveId] = useState<CapabilityId>("discover");
  const [presetIndex, setPresetIndex] = useState(0);
  const [activeCitation, setActiveCitation] = useState<number>(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string>("spec");
  const shouldReduceMotion = useReducedMotion();

  const activeCapability = CAPABILITIES.find((c) => c.id === activeId) || CAPABILITIES[0];
  const activePreset = DISCOVERY_PRESETS[presetIndex];
  const selectedCitation = CITATIONS.find((c) => c.num === activeCitation) || CITATIONS[0];
  const selectedNode = ASSET_NODES.find((n) => n.id === selectedNodeId) || ASSET_NODES[0];

  const transition = shouldReduceMotion
    ? { duration: 0 }
    : { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <section
      id="platform"
      className="bg-white border-t border-neutral-200 font-sans overflow-hidden scroll-mt-16"
    >
      <div className="max-w-[1120px] mx-auto border-x border-neutral-200 px-6 sm:px-10 lg:px-14 py-10 sm:py-12 lg:py-14">
        
        {/* ── HEADER: Controlled Editorial Typography ─────────────────────── */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={transition}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-7 border-b border-neutral-200"
        >
          <div className="max-w-2xl space-y-2.5">
            <span className="text-[11px] font-mono uppercase tracking-widest text-neutral-500 block">
              Core Capabilities
            </span>
            <h2 className="text-[28px] sm:text-[36px] lg:text-[42px] font-semibold tracking-[-0.03em] leading-[1.12] text-neutral-900">
              From organizational knowledge to operational intelligence.
            </h2>
            <p className="text-[14.5px] sm:text-[15.5px] text-neutral-600 leading-relaxed">
              Three connected capabilities. One enterprise intelligence layer.
            </p>
          </div>

          {/* Horizontal Capability Selector */}
          <div
            role="tablist"
            aria-label="Axios Core Capabilities"
            className="inline-flex items-center p-1 rounded-md border border-neutral-200 bg-[#FAF8F5] self-start lg:self-end shrink-0"
          >
            {CAPABILITIES.map((cap) => {
              const isSelected = activeId === cap.id;
              return (
                <button
                  key={cap.id}
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`panel-${cap.id}`}
                  onClick={() => setActiveId(cap.id)}
                  className={cn(
                    "relative px-4 py-2 rounded-sm text-xs sm:text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap focus:outline-none",
                    isSelected
                      ? "text-white"
                      : "text-neutral-600 hover:text-neutral-900"
                  )}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="capabilityTabPill"
                      transition={transition}
                      className="absolute inset-0 rounded-sm bg-neutral-900"
                    />
                  )}
                  <span className="relative z-10">{cap.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* ── UNIFIED INTERACTIVE SHOWCASE AREA ───────────────────────────── */}
        <div
          id={`panel-${activeCapability.id}`}
          role="tabpanel"
          className="mt-7 rounded-md border border-neutral-200 bg-[#FAF8F5] overflow-hidden"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 lg:min-h-[430px]">
            
            {/* Left Column: Concise Capability Description (4 cols) */}
            <div className="lg:col-span-4 p-6 sm:p-8 flex flex-col justify-between bg-white">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeCapability.id}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={transition}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                      {activeCapability.shortLabel}
                    </span>
                    <span className="text-[10px] font-mono text-neutral-400 uppercase">
                      Illustrative Demo
                    </span>
                  </div>

                  <h3 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.025em] leading-[1.2] text-neutral-900">
                    {activeCapability.title}
                  </h3>

                  <p className="text-[14px] text-neutral-600 leading-relaxed">
                    {activeCapability.summary}
                  </p>
                </motion.div>
              </AnimatePresence>

              <div className="pt-6 mt-6 border-t border-neutral-100 flex items-center justify-between">
                <Link
                  href={activeCapability.ctaHref}
                  className="text-[13px] font-semibold text-neutral-900 hover:text-neutral-600 inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>{activeCapability.ctaLabel}</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
            </div>

            {/* Right Column: Sophisticated Product Visualization (8 cols) */}
            <div className="lg:col-span-8 p-5 sm:p-7 bg-[#FAF8F5] flex flex-col justify-center">
              <AnimatePresence mode="wait">
                
                {/* ── VISUALIZATION 1: KNOWLEDGE DISCOVERY ─────────────────── */}
                {activeId === "discover" && (
                  <motion.div
                    key="viz-discover"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={transition}
                    className="space-y-3.5"
                  >
                    {/* Search Bar + Query Switcher */}
                    <div className="rounded-md border border-neutral-200 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <Search size={14} className="text-neutral-500 shrink-0" />
                        <span className="text-[13px] text-neutral-900 font-medium truncate">
                          {activePreset.query}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {DISCOVERY_PRESETS.map((preset, idx) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setPresetIndex(idx)}
                            className={cn(
                              "px-2 py-1 rounded-sm text-[10.5px] font-mono border transition-colors cursor-pointer",
                              presetIndex === idx
                                ? "bg-neutral-900 text-white border-neutral-900"
                                : "bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100"
                            )}
                          >
                            Sample {idx + 1}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Progressive Search Results */}
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activePreset.id}
                        initial={shouldReduceMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={shouldReduceMotion ? undefined : { opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="space-y-2.5"
                      >
                        {activePreset.results.map((res, idx) => (
                          <motion.div
                            key={res.doc}
                            initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: shouldReduceMotion ? 0 : 0.26,
                              delay: shouldReduceMotion ? 0 : idx * 0.07,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            className="rounded-md border border-neutral-200 bg-white p-3.5 hover:border-neutral-300 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <FileText size={13} className="text-neutral-500 shrink-0" />
                                <span className="text-xs font-semibold text-neutral-900 truncate">
                                  {res.doc}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[10.5px] font-mono text-neutral-500">
                                  {res.page}
                                </span>
                                <span className="px-1.5 py-0.5 rounded-sm text-[10px] font-mono bg-neutral-100 text-neutral-700 border border-neutral-200">
                                  {res.tag}
                                </span>
                              </div>
                            </div>

                            <p className="text-[12.5px] text-neutral-600 leading-relaxed">
                              {res.before}
                              <mark className="bg-amber-100/80 text-neutral-900 px-1 py-0.2 rounded-xs font-medium">
                                {res.highlight}
                              </mark>
                              {res.after}
                            </p>

                            <div className="mt-1.5 text-[10.5px] font-mono text-neutral-400">
                              {res.section}
                            </div>
                          </motion.div>
                        ))}
                      </motion.div>
                    </AnimatePresence>
                  </motion.div>
                )}

                {/* ── VISUALIZATION 2: GROUNDED INTELLIGENCE ───────────────── */}
                {activeId === "understand" && (
                  <motion.div
                    key="viz-understand"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={transition}
                    className="space-y-3.5"
                  >
                    {/* User Question */}
                    <div className="rounded-md border border-neutral-200 bg-white px-4 py-3 text-[13px] text-neutral-900 font-medium">
                      &ldquo;What is the relief valve cracking threshold for Pump P-101A before startup, and which isolation boundary applies?&rdquo;
                    </div>

                    {/* Grounded Response + Interactive Source Panel */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                      <div className="md:col-span-7 rounded-md border border-neutral-200 bg-white p-4 flex flex-col justify-between space-y-3">
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-[10.5px] font-mono text-neutral-500 border-b border-neutral-100 pb-2">
                            <span>GROUNDED RESPONSE</span>
                            <span>2 SOURCES CITED</span>
                          </div>
                          <p className="text-[13px] text-neutral-700 leading-relaxed">
                            Prior to unit startup, the relief valve must be verified to crack at{" "}
                            <strong className="font-semibold text-neutral-900">1.1x design MAWP</strong>{" "}
                            with calibrated test gauges
                            <button
                              type="button"
                              onClick={() => setActiveCitation(1)}
                              className={cn(
                                "inline-flex items-center justify-center ml-1 px-1.5 py-0.2 rounded-xs text-[10.5px] font-mono border cursor-pointer transition-colors",
                                activeCitation === 1
                                  ? "bg-neutral-900 text-white border-neutral-900"
                                  : "bg-neutral-100 text-neutral-700 border-neutral-300 hover:bg-neutral-200"
                              )}
                            >
                              [1]
                            </button>
                            .
                          </p>
                          <p className="text-[13px] text-neutral-700 leading-relaxed">
                            For Cooling Water Station 101, Centrifugal Pump P-101A is isolated at boundary{" "}
                            <strong className="font-semibold text-neutral-900">Valve VLV-302</strong>{" "}
                            while suction pressure is monitored via PT-101
                            <button
                              type="button"
                              onClick={() => setActiveCitation(2)}
                              className={cn(
                                "inline-flex items-center justify-center ml-1 px-1.5 py-0.2 rounded-xs text-[10.5px] font-mono border cursor-pointer transition-colors",
                                activeCitation === 2
                                  ? "bg-neutral-900 text-white border-neutral-900"
                                  : "bg-neutral-100 text-neutral-700 border-neutral-300 hover:bg-neutral-200"
                              )}
                            >
                              [2]
                            </button>
                            .
                          </p>
                        </div>

                        <div className="pt-2 border-t border-neutral-100 text-[11px] font-mono text-neutral-400">
                          Select [1] or [2] to inspect source excerpt
                        </div>
                      </div>

                      {/* Expandable / Animated Source Reference Panel */}
                      <div className="md:col-span-5 rounded-md border border-neutral-200 bg-white p-4 flex flex-col justify-between">
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={selectedCitation.num}
                            initial={shouldReduceMotion ? false : { opacity: 0, x: 6 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={shouldReduceMotion ? undefined : { opacity: 0, x: -6 }}
                            transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
                            className="space-y-2.5"
                          >
                            <div className="flex items-center justify-between text-[10.5px] font-mono text-neutral-500 border-b border-neutral-100 pb-2">
                              <span>SOURCE [{selectedCitation.num}]</span>
                              <span>{selectedCitation.location}</span>
                            </div>
                            <div className="text-xs font-semibold text-neutral-900 break-all">
                              {selectedCitation.doc}
                            </div>
                            <p className="text-[12px] text-neutral-600 leading-relaxed bg-[#FAF8F5] p-3 rounded-sm border border-neutral-200/80">
                              &ldquo;{selectedCitation.excerpt}&rdquo;
                            </p>
                          </motion.div>
                        </AnimatePresence>

                        <div className="flex items-center gap-1.5 pt-3 mt-3 border-t border-neutral-100">
                          {CITATIONS.map((c) => (
                            <button
                              key={c.num}
                              type="button"
                              onClick={() => setActiveCitation(c.num)}
                              className={cn(
                                "flex-1 py-1.5 rounded-sm text-[11px] font-mono border transition-colors cursor-pointer",
                                activeCitation === c.num
                                  ? "bg-neutral-900 text-white border-neutral-900"
                                  : "bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100"
                              )}
                            >
                              Source [{c.num}]
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ── VISUALIZATION 3: OPERATIONAL INTELLIGENCE ────────────── */}
                {activeId === "operate" && (
                  <motion.div
                    key="viz-operate"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={transition}
                    className="space-y-3.5"
                  >
                    {/* Central Asset Header Bar */}
                    <div className="rounded-md border border-neutral-200 bg-white px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GitBranch size={14} className="text-neutral-700 shrink-0" />
                        <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 truncate">
                          Asset: Centrifugal Pump P-101A
                        </span>
                      </div>
                      <span className="text-[10.5px] font-mono text-neutral-500 shrink-0">
                        Station 101 · Context Explorer
                      </span>
                    </div>

                    {/* Connected Nodes + Context Inspector */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                      {/* 4 Interactive Connected Context Nodes */}
                      <div className="md:col-span-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2">
                        {ASSET_NODES.map((node) => {
                          const isNodeActive = selectedNodeId === node.id;
                          return (
                            <button
                              key={node.id}
                              type="button"
                              onClick={() => setSelectedNodeId(node.id)}
                              className={cn(
                                "w-full text-left p-3 rounded-md border transition-colors flex items-center justify-between gap-2 cursor-pointer",
                                isNodeActive
                                  ? "bg-neutral-900 text-white border-neutral-900"
                                  : "bg-white text-neutral-900 border-neutral-200 hover:border-neutral-300"
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={cn(
                                    "w-6 h-6 rounded-sm flex items-center justify-center shrink-0 border",
                                    isNodeActive
                                      ? "bg-white/10 border-white/20 text-white"
                                      : "bg-neutral-50 border-neutral-200 text-neutral-600"
                                  )}
                                >
                                  {node.icon === "doc" && <FileText size={12} />}
                                  {node.icon === "wrench" && <Wrench size={12} />}
                                  {node.icon === "shield" && <ShieldCheck size={12} />}
                                  {node.icon === "activity" && <Activity size={12} />}
                                </span>
                                <div className="min-w-0">
                                  <div
                                    className={cn(
                                      "text-[10px] font-mono uppercase tracking-wider",
                                      isNodeActive ? "text-neutral-300" : "text-neutral-400"
                                    )}
                                  >
                                    {node.category}
                                  </div>
                                  <div className="text-xs font-semibold truncate">
                                    {node.label}
                                  </div>
                                </div>
                              </div>
                              <ChevronRight
                                size={14}
                                className={cn(
                                  "shrink-0 transition-transform",
                                  isNodeActive ? "text-white translate-x-0.5" : "text-neutral-400"
                                )}
                              />
                            </button>
                          );
                        })}
                      </div>

                      {/* Inspector Panel */}
                      <div className="md:col-span-6 rounded-md border border-neutral-200 bg-white p-4 flex flex-col justify-between">
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={selectedNode.id}
                            initial={shouldReduceMotion ? false : { opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={shouldReduceMotion ? undefined : { opacity: 0, y: -5 }}
                            transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
                            className="space-y-3"
                          >
                            <div className="flex items-center justify-between text-[10.5px] font-mono text-neutral-500 border-b border-neutral-100 pb-2">
                              <span>{selectedNode.category.toUpperCase()}</span>
                              <span>{selectedNode.ref}</span>
                            </div>

                            <h4 className="text-sm font-semibold text-neutral-900">
                              {selectedNode.label}
                            </h4>

                            <p className="text-[12.5px] text-neutral-600 leading-relaxed">
                              {selectedNode.summary}
                            </p>

                            <div className="space-y-1.5 pt-1">
                              {selectedNode.details.map((detail) => (
                                <div
                                  key={detail}
                                  className="px-2.5 py-1.5 rounded-sm bg-[#FAF8F5] border border-neutral-200/80 text-[11.5px] font-mono text-neutral-700"
                                >
                                  {detail}
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        </AnimatePresence>

                        <div className="pt-3 mt-3 border-t border-neutral-100 text-[10.5px] font-mono text-neutral-400">
                          Linked to Pump P-101A · Illustrative context
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

              </AnimatePresence>
            </div>

          </div>
        </div>

      </div>
    </section>
  );
}
