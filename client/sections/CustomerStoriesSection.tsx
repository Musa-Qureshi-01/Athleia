"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

interface CapabilityItem {
  id: string;
  name: string;
  headline: string;
  summary: string;
  highlights: Array<{ value: string; label: string }>;
  image: string;
  imageAlt: string;
  linkText: string;
  linkHref: string;
}

const CAPABILITIES: CapabilityItem[] = [
  {
    id: "enterprise-search",
    name: "Enterprise Search",
    headline: "Hybrid semantic and keyword discovery across technical repositories.",
    summary:
      "Retrieve engineering specifications, standard operating procedures, and operational records using dense vector embeddings paired with BM25 keyword ranking and Reciprocal Rank Fusion.",
    highlights: [
      { value: "Hybrid", label: "Vector + BM25 retrieval" },
      { value: "RRF", label: "Reciprocal rank fusion" },
      { value: "RBAC", label: "Role-scoped access" },
    ],
    image: "/hero-fluid-ribbon.png",
    imageAlt: "Axios Enterprise Search architecture",
    linkText: "Explore Enterprise Search",
    linkHref: "/products/ingestion-pipeline",
  },
  {
    id: "workforce-assistant",
    name: "Workforce Assistant",
    headline: "Grounded Q&A and technical reasoning with explicit source citations.",
    summary:
      "Workforce Copilot helps engineering, operations, and corporate teams synthesize procedures, compare revisions, and review technical documents with clickable section and page references.",
    highlights: [
      { value: "Cited", label: "Source-attributed answers" },
      { value: "Multi-Turn", label: "Contextual conversation" },
      { value: "Sandbox", label: "Isolated evaluation mode" },
    ],
    image: "/hero-fluid-ribbon.png",
    imageAlt: "Axios Workforce Assistant",
    linkText: "Explore Workforce Assistant",
    linkHref: "/products/workforce-copilot",
  },
  {
    id: "knowledge-intelligence",
    name: "Knowledge Intelligence",
    headline: "Connect assets, documentation, and institutional engineering context.",
    summary:
      "Structure relationships between equipment tags, P&ID drawings, design specifications, and maintenance history so teams can trace dependencies across complex facilities.",
    highlights: [
      { value: "Graph", label: "Asset & doc relationships" },
      { value: "Specs", label: "Technical doc parsing" },
      { value: "Context", label: "Cross-system linking" },
    ],
    image: "/hero-fluid-ribbon.png",
    imageAlt: "Axios Knowledge Intelligence",
    linkText: "Explore Knowledge Intelligence",
    linkHref: "/products/knowledge-graph",
  },
  {
    id: "maintenance-intelligence",
    name: "Maintenance Intelligence",
    headline: "Support reliability teams with structured equipment and SOP context.",
    summary:
      "Surface historical maintenance logs, inspection notes, and isolation procedures alongside asset records to help reliability engineers prepare troubleshooting and repair plans.",
    highlights: [
      { value: "Logs", label: "Maintenance history search" },
      { value: "SOPs", label: "Isolation & repair steps" },
      { value: "Assets", label: "Equipment context" },
    ],
    image: "/hero-fluid-ribbon.png",
    imageAlt: "Axios Maintenance Intelligence",
    linkText: "Explore Maintenance Intelligence",
    linkHref: "/products/maintenance-intelligence",
  },
  {
    id: "safety-compliance",
    name: "Safety & Compliance",
    headline: "Assist safety reviews with policy-aware retrieval and tenant isolation.",
    summary:
      "Cross-reference operating procedures against internal safety standards while enforcing organizational RBAC, Row-Level Security boundaries, and isolated evaluation accounts.",
    highlights: [
      { value: "RLS", label: "Tenant boundary isolation" },
      { value: "Policies", label: "SOP compliance review" },
      { value: "WorkOS", label: "Enterprise identity layer" },
    ],
    image: "/hero-fluid-ribbon.png",
    imageAlt: "Axios Safety and Compliance",
    linkText: "Explore Safety & Compliance",
    linkHref: "/products/compliance-intelligence",
  },
];

export function CustomerStoriesSection() {
  const [openId, setOpenId] = useState<string | null>("enterprise-search");

  const toggleItem = (id: string) => {
    setOpenId(openId === id ? null : id);
  };

  return (
    <section
      id="customers"
      className="bg-white border-t border-neutral-200 font-sans overflow-hidden scroll-mt-16"
    >
      <div className="max-w-[1120px] mx-auto border-x border-neutral-200 px-6 sm:px-10 lg:px-14 py-8 sm:py-10 lg:py-12">
        
        {/* "One platform. Every workflow." Product Capability Accordion */}
        <div className="pb-3 mb-5 border-b border-neutral-200">
          <span className="text-[12px] font-mono font-medium text-neutral-500 uppercase tracking-wider">
            One platform. Every operational workflow.
          </span>
        </div>

        {/* Section Header Grid */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-7 sm:mb-8">
          <div className="max-w-lg">
            <h2 className="text-[28px] sm:text-[36px] lg:text-[42px] font-bold tracking-[-0.035em] text-neutral-900 leading-[1.08] font-sans">
              Core capabilities built for enterprise &amp; industrial work.
            </h2>
          </div>

          <div className="max-w-md">
            <p className="text-[14px] sm:text-[15px] text-neutral-600 leading-relaxed font-sans">
              Explore the core modules powering Axios across knowledge discovery, workforce assistance, asset intelligence, maintenance, and safety review.
            </p>
          </div>

          <div>
            <Link
              href="/login"
              className="h-9.5 px-4.5 rounded-md bg-black hover:bg-neutral-800 text-white text-[13px] font-semibold flex items-center justify-center transition-colors shadow-xs whitespace-nowrap cursor-pointer"
            >
              Create a personal account
            </Link>
          </div>
        </div>

        {/* Boxed Product Capability Accordion */}
        <div className="rounded-md border border-neutral-200/90 bg-white overflow-hidden shadow-xs divide-y divide-neutral-200">
          {CAPABILITIES.map((cap) => {
            const isOpen = openId === cap.id;

            return (
              <div
                key={cap.id}
                className={cn(
                  "transition-colors duration-200",
                  isOpen ? "bg-[#FAF8F5]" : "bg-white hover:bg-neutral-50/70"
                )}
              >
                {/* Header Row */}
                <button
                  onClick={() => toggleItem(cap.id)}
                  className="w-full px-5 py-3.5 sm:px-6 sm:py-4 flex items-center justify-between gap-4 sm:gap-6 text-left cursor-pointer focus:outline-none"
                  aria-expanded={isOpen}
                >
                  <div className="flex items-center gap-3.5 sm:gap-5 flex-1 min-w-0">
                    <div
                      className={cn(
                        "w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors",
                        isOpen
                          ? "bg-black text-white"
                          : "border border-neutral-300 text-neutral-600 bg-white"
                      )}
                    >
                      {isOpen ? (
                        <span className="text-[12px] font-bold leading-none select-none">✕</span>
                      ) : (
                        <Plus size={12} strokeWidth={2.5} />
                      )}
                    </div>

                    {/* Capability Name (Clean text, no non-functional icon) */}
                    <div className="w-44 sm:w-52 shrink-0 text-neutral-900 font-semibold text-xs sm:text-sm whitespace-nowrap">
                      {cap.name}
                    </div>

                    {/* Headline Statement */}
                    <p className="text-[13.5px] sm:text-[15px] font-medium text-neutral-700 font-sans tracking-tight truncate sm:whitespace-normal">
                      {cap.headline}
                    </p>
                  </div>
                </button>

                {/* Expanded Content Drawer */}
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-5 pb-5 sm:px-6 sm:pb-6 pt-2 border-t border-neutral-200/50">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                          
                          {/* Left Column */}
                          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
                            
                            <div className="grid grid-cols-3 gap-3 sm:flex sm:items-start sm:gap-6 pt-1">
                              {cap.highlights.map((m, idx) => (
                                <div key={idx} className="flex items-start gap-3 sm:gap-6">
                                  <div>
                                    <div className="text-[18px] sm:text-[24px] font-bold text-neutral-900 tracking-tight leading-none font-sans">
                                      {m.value}
                                    </div>
                                    <div className="text-[11px] sm:text-[12px] text-neutral-500 font-sans mt-1 leading-tight">
                                      {m.label}
                                    </div>
                                  </div>
                                  {idx < cap.highlights.length - 1 && (
                                    <div className="hidden sm:block w-px h-9 bg-neutral-200 shrink-0 self-center" />
                                  )}
                                </div>
                              ))}
                            </div>

                            <p className="text-[13.5px] sm:text-[14px] text-neutral-600 leading-relaxed font-sans max-w-xl">
                              {cap.summary}
                            </p>

                            <div>
                              <Link
                                href={cap.linkHref}
                                className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#2c5252] hover:underline group"
                              >
                                <span className="w-2 h-2 rounded-full bg-[#2c5252] inline-block" />
                                <span>{cap.linkText}</span>
                              </Link>
                            </div>
                          </div>

                          {/* Right Column: Visual Preview */}
                          <div className="lg:col-span-5">
                            <div className="rounded-md overflow-hidden h-[170px] sm:h-[190px] relative border border-neutral-200/80 shadow-xs bg-[#0d1436] flex items-end p-4">
                              <img
                                src={cap.image}
                                alt={cap.imageAlt}
                                className="absolute inset-0 w-full h-full object-cover opacity-85"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                              <div className="relative z-10 text-white">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-white/75 block">
                                  Axios Capability Module
                                </span>
                                <span className="text-sm font-bold">{cap.name}</span>
                              </div>
                            </div>
                          </div>

                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
}
