"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { ArrowRight, CheckCircle2, Lock, Shield, Zap } from "lucide-react";

const PILLARS = [
  {
    id: "context",
    title: "Context.",
    headline: "Connect engineering documents, asset records, and operational SOPs.",
    description: "Axios structures organizational memory across technical specifications, maintenance logs, and enterprise documents into a unified knowledge graph (illustrative model).",
    iconType: "corners",
    visualDetails: {
      type: "graph",
      title: "Illustrative Organizational Knowledge Graph",
      badge: "Illustrative Sample",
      content: [
        { label: "Engineering Architecture & Design Specs", type: "Technical Docs", color: "bg-blue-500" },
        { label: "Pump Station P&ID & Asset Relationships", type: "Equipment & P&IDs", color: "bg-indigo-500" },
        { label: "Scheduled Maintenance & Inspection Logs", type: "Maintenance History", color: "bg-emerald-500" },
        { label: "Safety Procedures & Regulatory Checklists", type: "Safety & Compliance", color: "bg-amber-500" },
        { label: "Organizational Roles & Tenant Boundaries", type: "Access Control", color: "bg-purple-500" },
      ],
    },
  },
  {
    id: "intelligence",
    title: "Intelligence.",
    headline: "Hybrid semantic and keyword retrieval with source attribution.",
    description: "Every response is designed to pair dense vector search with exact keyword matching, grounding answers in retrieved organizational passages with explicit citations.",
    iconType: "grid",
    visualDetails: {
      type: "synthesis",
      title: "Grounded Retrieval & Synthesis Pipeline",
      badge: "Illustrative Architecture",
      content: [
        { title: "Query Intent Analysis", status: "Dense Semantic Vector + BM25 Keyword Hybrid Retrieval" },
        { title: "Permission-Filtered Context", status: "Top relevant passages filtered by organizational role" },
        { title: "Source Attribution", status: "Responses reference retrieved document sections and pages" },
        { title: "Gateway Model Routing", status: "Requests routed through the central Axios AI Gateway" },
      ],
    },
  },
  {
    id: "permissions",
    title: "Permissions.",
    headline: "Organizational access control built into the core architecture.",
    description: "Axios enforces multi-tenant isolation and Role-Based Access Control (RBAC) with Row-Level Security (RLS), alongside isolated Evaluation Sandboxes for previews.",
    iconType: "lock",
    visualDetails: {
      type: "acl",
      title: "Organizational RBAC & Tenant Isolation",
      badge: "Illustrative Policy View",
      content: [
        { role: "Organization Admin", access: "Tenant configuration & organizational user directory", status: "Authorized", statusColor: "text-emerald-700 bg-emerald-50" },
        { role: "Engineering Member", access: "Indexed technical specs, SOPs & maintenance records", status: "Authorized", statusColor: "text-emerald-700 bg-emerald-50" },
        { role: "Evaluation account", access: "Private personal workspace", status: "Authenticated", statusColor: "text-amber-700 bg-amber-50" },
        { role: "Cross-Tenant Request", access: "External organization records & private schemas", status: "Blocked (RLS)", statusColor: "text-rose-700 bg-rose-50" },
      ],
    },
  },
  {
    id: "efficiency",
    title: "Efficiency.",
    headline: "Focused context retrieval instead of oversized, noisy prompts.",
    description: "By retrieving only relevant passages before inference, Axios aims to reduce unnecessary context overhead while keeping technical answers concise and verifiable.",
    iconType: "lightning",
    visualDetails: {
      type: "efficiency",
      title: "Focused Context Retrieval Architecture",
      badge: "Design Principle",
      content: [
        { label: "Retrieval Scope", value: "Top-K Chunks", note: "Passages ranked via Reciprocal Rank Fusion" },
        { label: "Routing Layer", value: "API Gateway", note: "Rate limiting, retries & circuit breaking" },
        { label: "Sandbox Mode", value: "Quota-Bounded", note: "Dedicated evaluation limits per session" },
      ],
    },
  },
] as const;

export function ValuePropositionSection() {
  const [selectedId, setSelectedId] = useState<string>("context");
  const activePillar = PILLARS.find((p) => p.id === selectedId) || PILLARS[0];

  return (
    <section id="problem-statement" className="border-t border-neutral-200 bg-white font-sans overflow-hidden">
      <div className="max-w-[1120px] mx-auto border-x border-neutral-200">
        
        {/* Top Row: Left Heading + Right Focused Retrieval Card */}
        <div className="px-6 sm:px-12 lg:px-16 xl:pl-20 py-12 sm:py-16 lg:py-20 flex flex-col lg:flex-row lg:items-center justify-between gap-10 lg:gap-14">
          
          {/* Left: 3-Tier Bold Statement */}
          <div className="max-w-2xl">
            <h2 className="text-[34px] sm:text-[46px] lg:text-[52px] font-bold tracking-[-0.038em] leading-[1.08] text-neutral-900 font-sans">
              <span className="block text-neutral-900">Intelligence should scale.</span>
              <span className="block text-neutral-700">Complexity shouldn&apos;t.</span>
              <span className="block text-neutral-500">Built for focused enterprise context.</span>
            </h2>
          </div>

          {/* Right: Context Architecture Card with Diagonal Hatch Pattern & Dotted Trend Curve */}
          <div className="relative rounded-lg border border-neutral-200/90 overflow-hidden p-6 sm:p-7 w-full lg:w-[460px] shrink-0 bg-white shadow-xs">
            {/* Fine Diagonal Hatch Pattern */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: "repeating-linear-gradient(45deg, #000000 0, #000000 0.8px, transparent 0.8px, transparent 7px)",
                opacity: 0.035,
              }}
            />

            <div className="relative z-10 flex flex-col justify-between min-h-[120px]">
              {/* Black Rounded Square Icon */}
              <div className="w-9 h-9 rounded-md bg-black text-white flex items-center justify-center shrink-0 shadow-xs mb-3">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="5" cy="12" r="2.5" />
                  <path d="M10 7.5c2.3 2.3 2.3 6.7 0 9" />
                  <path d="M14 4.5c3.8 3.8 3.8 11.2 0 15" />
                </svg>
              </div>

              {/* Focused Context Explanation */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-6">
                <div>
                  <p className="text-[13px] sm:text-[14px] text-neutral-600 font-normal font-sans leading-tight">
                    Context architecture:
                  </p>
                  <div className="text-[20px] sm:text-[24px] font-bold text-neutral-900 tracking-[-0.02em] font-sans leading-snug mt-1">
                    Targeted hybrid retrieval
                  </div>
                </div>
                <div className="text-[11px] font-mono text-neutral-500 uppercase tracking-wider shrink-0">
                  Vector + BM25
                </div>
              </div>
            </div>

            {/* Rising Dotted Trendline along Bottom */}
            <div className="absolute inset-x-0 bottom-0 h-16 pointer-events-none overflow-hidden">
              <svg viewBox="0 0 500 80" preserveAspectRatio="none" className="w-full h-full text-neutral-300">
                <path
                  d="M 0,72 Q 130,68 240,55 T 400,30 T 500,8"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeDasharray="3 3"
                />
              </svg>
            </div>
          </div>

        </div>

        {/* Horizontal Hairline Divider */}
        <div className="border-t border-neutral-200" />

        {/* 4 Equal Interactive Columns */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-neutral-200">
          {PILLARS.map((pillar) => {
            const isSelected = selectedId === pillar.id;

            return (
              <button
                key={pillar.id}
                onClick={() => setSelectedId(pillar.id)}
                className={cn(
                  "p-6 sm:p-8 text-left transition-all duration-150 flex flex-col justify-start relative group cursor-pointer focus:outline-none",
                  isSelected ? "bg-[#FAFBFD]" : "bg-white hover:bg-[#FCFCFD]"
                )}
              >
                {/* Active Indicator Top Line */}
                {isSelected && (
                  <motion.div
                    layoutId="pillarActiveIndicator"
                    className="absolute top-0 left-0 right-0 h-[2px] bg-neutral-900"
                  />
                )}

                {/* Pillar Icon */}
                <div className="mb-5 text-neutral-800">
                  {pillar.iconType === "corners" && (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 8V4h4" />
                      <path d="M20 8V4h-4" />
                      <path d="M4 16v4h4" />
                      <path d="M20 16v4h-4" />
                    </svg>
                  )}
                  {pillar.iconType === "grid" && (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="8" cy="6" r="1.3" />
                      <circle cx="16" cy="6" r="1.3" />
                      <circle cx="8" cy="12" r="1.3" />
                      <circle cx="16" cy="12" r="1.3" />
                      <circle cx="8" cy="18" r="1.3" />
                      <circle cx="16" cy="18" r="1.3" />
                    </svg>
                  )}
                  {pillar.iconType === "lock" && (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="5" y="11" width="14" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                  )}
                  {pillar.iconType === "lightning" && (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                    </svg>
                  )}
                </div>

                {/* Title + Description Inline */}
                <p className="text-[14px] sm:text-[15px] leading-relaxed font-sans">
                  <span className="font-bold text-neutral-900 mr-1.5">{pillar.title}</span>
                  <span className="text-neutral-500 font-normal">{pillar.headline}</span>
                </p>
              </button>
            );
          })}
        </div>

        {/* Interactive Architecture Visualizer for Selected Pillar */}
        <div className="border-t border-neutral-200 bg-[#FAFAFC] p-6 sm:p-10 lg:p-12">
          <div className="max-w-4xl mx-auto rounded-lg border border-neutral-200/90 bg-white shadow-sm p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-6 border-b border-neutral-100 gap-2">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#2c5252] font-semibold block">
                  {activePillar.title} Architecture Explorer
                </span>
                <h4 className="text-base font-bold text-neutral-900 mt-0.5">
                  {activePillar.visualDetails.title}
                </h4>
              </div>
              <div className="px-2.5 py-0.5 rounded-md border border-neutral-200 bg-neutral-50 text-[11px] font-mono font-medium text-neutral-600 self-start sm:self-auto">
                {activePillar.visualDetails.badge}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activePillar.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                {activePillar.visualDetails.type === "graph" && (
                  <div className="space-y-2.5">
                    {activePillar.visualDetails.content.map((node, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3.5 rounded-md bg-neutral-50/80 border border-neutral-200/70 text-xs sm:text-[13px]"
                      >
                        <div className="flex items-center gap-3 font-medium text-neutral-900">
                          <span className={cn("w-2.5 h-2.5 rounded-full shrink-0", node.color)} />
                          <span>{node.label}</span>
                        </div>
                        <span className="font-mono text-neutral-400 text-[11px]">
                          {node.type}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activePillar.visualDetails.type === "synthesis" && (
                  <div className="space-y-3">
                    {activePillar.visualDetails.content.map((step, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-md bg-neutral-50/80 border border-neutral-200/70 flex items-start gap-3.5 text-xs sm:text-[13px]"
                      >
                        <div className="w-5 h-5 rounded-md bg-neutral-900 text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                          {idx + 1}
                        </div>
                        <div>
                          <div className="font-bold text-neutral-900">{step.title}</div>
                          <div className="text-neutral-500 text-[11px] mt-0.5 font-mono">{step.status}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activePillar.visualDetails.type === "acl" && (
                  <div className="space-y-2.5">
                    {activePillar.visualDetails.content.map((row, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-md bg-neutral-50/80 border border-neutral-200/70 flex items-center justify-between text-xs sm:text-[13px]"
                      >
                        <div>
                          <span className="font-bold text-neutral-900 block">{row.role}</span>
                          <span className="text-neutral-500 text-[11px]">{row.access}</span>
                        </div>
                        <span className={cn("px-2.5 py-0.5 rounded-md text-[11px] font-mono font-medium", row.statusColor)}>
                          {row.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activePillar.visualDetails.type === "efficiency" && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {activePillar.visualDetails.content.map((stat, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-md bg-neutral-50/80 border border-neutral-200/70 flex flex-col justify-between"
                      >
                        <div>
                          <span className="text-[11px] font-mono text-neutral-500 uppercase">{stat.label}</span>
                          <div className="text-xl sm:text-2xl font-bold text-neutral-900 font-sans mt-1">
                            {stat.value}
                          </div>
                        </div>
                        <p className="text-[11px] text-neutral-400 mt-2 font-mono">{stat.note}</p>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            <div className="mt-5 pt-4 border-t border-neutral-100 flex items-center justify-between text-xs">
              <span className="text-neutral-500 font-sans">
                {activePillar.description}
              </span>
              <Link
                href="/products/workforce-copilot"
                className="font-medium text-[#2c5252] hover:text-[#224141] inline-flex items-center gap-1 shrink-0 ml-4"
              >
                Learn more <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}
