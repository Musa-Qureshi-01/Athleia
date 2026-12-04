"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Building2, Stethoscope, Cpu, ShoppingBag, Factory, Briefcase, ArrowRight, ShieldCheck, CheckCircle2, Radio, FileSearch, BookOpen, History, GitBranch, Layers, Wrench, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { AxiosMark } from "@/components/ui/AxiosMark";

interface IndustryTab {
  id: string;
  name: string;
  icon: React.ElementType;
  heading: string;
  features: {
    icon: React.ElementType;
    text: string;
  }[];
  testimonial: {
    quote: string;
    author: string;
    role: string;
  };
  demo: {
    query: string;
    outputTitle: string;
    outputSummary: string;
    affectedRoles: string[];
    actionItems: string[];
    citations: { name: string; app: string }[];
  };
}

const INDUSTRIES: IndustryTab[] = [
  {
    id: "industrial-manufacturing",
    name: "Industrial & Manufacturing",
    icon: Factory,
    heading: "Axios connects engineering specs, P&ID schematics, and maintenance history for plant and reliability teams.",
    features: [
      {
        icon: Radio,
        text: "Unify operations, engineering, and maintenance documentation in one searchable layer",
      },
      {
        icon: FileSearch,
        text: "Locate equipment isolation procedures, valve specs, and revision notes with citations",
      },
      {
        icon: BookOpen,
        text: "Preserve institutional troubleshooting knowledge across shifts and facilities",
      },
    ],
    testimonial: {
      quote: "Designed for manufacturing and process environments where technicians need exact procedure references rather than generic summaries.",
      author: "Operational Focus",
      role: "Plant & Reliability Workflows",
    },
    demo: {
      query: "Summarize Engineering Change Order ECO-8842 for valve MOV-401 and outline required calibration checks.",
      outputTitle: "Engineering Change Order ECO-8842 Summary",
      outputSummary: "Illustrative workflow: Electro-pneumatic positioner update on high-pressure steam valve (MOV-401), narrowing setpoint tolerance from ±5% to ±1.5%.",
      affectedRoles: ["Plant Operations", "Instrumentation", "Reliability Engineering"],
      actionItems: [
        "Verify 4-20mA loop calibration on DCS rack 3B before shift transition",
        "Review amended maintenance SOP-P401 with shift supervisor",
      ],
      citations: [
        { name: "PID-Drawing-Steam-Unit4-RevE.pdf", app: "Engineering Specs" },
        { name: "Maintenance_SOP_P401_Amended.pdf", app: "SOP Repository" },
      ],
    },
  },
  {
    id: "energy-utilities",
    name: "Energy & Utilities",
    icon: Cpu,
    heading: "Axios helps grid, generation, and utility operators query asset manuals, outage runbooks, and safety procedures.",
    features: [
      {
        icon: ShieldCheck,
        text: "Scope technical and grid documentation strictly by organizational role and facility boundary",
      },
      {
        icon: FileSearch,
        text: "Search substation schematics, relay settings, and OEM equipment manuals using hybrid retrieval",
      },
      {
        icon: History,
        text: "Surface relevant historical incident notes alongside current standard operating procedures",
      },
    ],
    testimonial: {
      quote: "Built to bridge field operations manuals, substation specifications, and regulatory compliance documentation.",
      author: "Operational Focus",
      role: "Generation & Grid Operations",
    },
    demo: {
      query: "Retrieve isolation boundary steps and pressure thresholds for Cooling Water Station 101 Pump P-101A.",
      outputTitle: "Pump Station Isolation Context",
      outputSummary: "Illustrative workflow: Centrifugal Pump P-101A is monitored by Pressure Transmitter PT-101 (150 PSI operating suction pressure) with isolation boundary at Valve VLV-302.",
      affectedRoles: ["Control Room Operators", "Field Maintenance", "Safety Officer"],
      actionItems: [
        "Confirm lock-out/tag-out boundary at Valve VLV-302",
        "Verify PT-101 pressure reading prior to maintenance clearance",
      ],
      citations: [
        { name: "PND-4012_PUMP_STATION_PID.pdf", app: "P&ID Archive" },
        { name: "SOP-804_Boiler_Feed_Manual.pdf", app: "Operations SOP" },
      ],
    },
  },
  {
    id: "engineering-maintenance",
    name: "Engineering & Maintenance",
    icon: Wrench,
    heading: "Axios connects asset relationships, inspection logs, and design specifications for faster root-cause triage.",
    features: [
      {
        icon: Radio,
        text: "Map parent-child asset hierarchies, components, and linked technical manuals",
      },
      {
        icon: FileSearch,
        text: "Cross-reference recurring vibration or thermal fault notes against OEM tolerances",
      },
      {
        icon: GitBranch,
        text: "Trace design changes and architecture specs back to the originating engineering document",
      },
    ],
    testimonial: {
      quote: "Connects asset knowledge graphs with maintenance history so engineers spend less time hunting through folders.",
      author: "Operational Focus",
      role: "Asset & Reliability Engineering",
    },
    demo: {
      query: "Check prior bearing inspection notes and OEM alignment tolerances for Turbine Compressor C-302.",
      outputTitle: "Compressor C-302 Maintenance Context",
      outputSummary: "Illustrative workflow: Retrieved 2 prior inspection entries noting bearing housing checks and OEM shaft alignment specification tolerances.",
      affectedRoles: ["Mechanical Reliability", "Rotating Equipment Lead", "Maintenance Planner"],
      actionItems: [
        "Inspect coupling alignment against OEM tolerance table in Section 4.1",
        "Log updated inspection notes in maintenance work order",
      ],
      citations: [
        { name: "C302_Compressor_OEM_Manual.pdf", app: "Asset Library" },
        { name: "Q3_Rotating_Equipment_Log.md", app: "Maintenance" },
      ],
    },
  },
  {
    id: "safety-compliance",
    name: "Safety & Compliance",
    icon: ShieldCheck,
    heading: "Axios supports safety audits and policy reviews with source-attributed guidance and tenant isolation.",
    features: [
      {
        icon: ShieldCheck,
        text: "Enforce organizational RBAC and Row-Level Security across sensitive compliance documents",
      },
      {
        icon: FileSearch,
        text: "Compare internal SOPs against regulatory checklists with section-level provenance",
      },
      {
        icon: ShieldCheck,
        text: "Keep evaluation sandboxes strictly isolated from production organizational records",
      },
    ],
    testimonial: {
      quote: "Designed to keep human safety reviewers in control with verifiable document citations and strict access boundaries.",
      author: "Operational Focus",
      role: "HSE & Compliance Review",
    },
    demo: {
      query: "Compare cooling water maintenance SOP-P401 against annual hydrostatic relief valve inspection checklist.",
      outputTitle: "SOP Compliance Review Summary",
      outputSummary: "Illustrative workflow: SOP-P401 references the 1.1x design MAWP relief valve test threshold; two documentation sign-off fields require annual supervisor attestation.",
      affectedRoles: ["HSE Compliance Lead", "Plant Manager", "Quality Assurance"],
      actionItems: [
        "Confirm annual hydrostatic test record is attached to SOP-P401",
        "Route updated checklist for safety supervisor sign-off",
      ],
      citations: [
        { name: "SOP-804_Pressure_Safety_Checklist.pdf", app: "Compliance" },
        { name: "Maintenance_SOP_P401_Amended.pdf", app: "Safety SOPs" },
      ],
    },
  },
  {
    id: "enterprise-operations",
    name: "Enterprise Operations",
    icon: Briefcase,
    heading: "Axios brings internal policies, technical documentation, and onboarding knowledge into one governed workspace.",
    features: [
      {
        icon: ShieldCheck,
        text: "Separate organizational tenant data cleanly with WorkOS-backed authentication",
      },
      {
        icon: FileSearch,
        text: "Answer cross-functional operational questions grounded in approved internal docs",
      },
      {
        icon: Layers,
        text: "Provide an isolated Evaluation Preview for teams assessing Axios before rollout",
      },
    ],
    testimonial: {
      quote: "Unifies engineering, operations, and internal documentation workflows under a single permission-aware interface.",
      author: "Operational Focus",
      role: "Cross-Functional Teams",
    },
    demo: {
      query: "Summarize onboarding architecture overview for the Axios API Gateway and retrieval pipeline.",
      outputTitle: "Platform Architecture Brief",
      outputSummary: "Illustrative workflow: Traffic enters via the Central API Gateway (rate limiting, circuit breaking) and routes to hybrid Retrieval and grounded Reasoning services.",
      affectedRoles: ["Platform Engineering", "IT Administration", "Operations Lead"],
      actionItems: [
        "Review role permissions in Organizational Service configuration",
        "Verify evaluation sandbox boundaries before inviting pilot reviewers",
      ],
      citations: [
        { name: "System_Architecture_&_Design_Specification.pdf", app: "Engineering" },
        { name: "Gateway_Routing_Reference.md", app: "Platform Docs" },
      ],
    },
  },
];

export function IndustrySolutionsSection() {
  const [activeTab, setActiveTab] = useState<string>("industrial-manufacturing");
  const current = INDUSTRIES.find((ind) => ind.id === activeTab) || INDUSTRIES[0];

  return (
    <section id="industries" className="bg-white border-t border-neutral-200 font-sans overflow-hidden scroll-mt-16">
      <div className="max-w-[1120px] mx-auto border-x border-neutral-200 px-6 sm:px-10 lg:px-14 py-8 sm:py-10 lg:py-12">
        
        {/* Section Headline */}
        <div className="mb-5 sm:mb-6">
          <h2 className="text-[28px] sm:text-[36px] lg:text-[42px] font-bold tracking-[-0.035em] text-neutral-900 leading-[1.1] font-sans">
            Enterprise AI that speaks your industry&apos;s language.
          </h2>
        </div>

        {/* Industry Tabs Bar with Clean Hairline Underline */}
        <div className="border-b border-neutral-200 mb-6 sm:mb-7 overflow-x-auto scrollbar-none">
          <div className="flex items-center gap-6 sm:gap-9 min-w-[640px]">
            {INDUSTRIES.map((ind) => {
              const isActive = activeTab === ind.id;
              return (
                <button
                  key={ind.id}
                  onClick={() => setActiveTab(ind.id)}
                  className={cn(
                    "pb-2.5 text-[14px] sm:text-[15px] font-medium transition-colors relative cursor-pointer whitespace-nowrap",
                    isActive ? "text-[#2c5252]" : "text-neutral-500 hover:text-neutral-900"
                  )}
                >
                  {ind.name}
                  {isActive && (
                    <motion.div
                      layoutId="industryTabUnderline"
                      className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#2c5252]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2-Column Responsive Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          
          {/* Left Column: Context Card + Focus Card (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            
            {/* Main Value Proposition Card */}
            <div className="rounded-md border border-neutral-200/90 bg-white p-5 sm:p-6 shadow-xs">
              <h3 className="text-[18px] sm:text-[20px] font-bold text-neutral-900 leading-[1.25] tracking-tight font-sans mb-4">
                {current.heading}
              </h3>

              {/* 3 Bullet Features */}
              <div className="space-y-3.5 divide-y divide-neutral-100">
                {current.features.map((feat, idx) => {
                  const Icon = feat.icon;
                  return (
                    <div key={idx} className={cn("flex items-start gap-3", idx > 0 && "pt-3.5")}>
                      <div className="w-7 h-7 rounded-md bg-neutral-50 border border-neutral-200/80 flex items-center justify-center shrink-0 text-neutral-800 shadow-2xs mt-0.5">
                        <Icon size={14} />
                      </div>
                      <p className="text-[13px] sm:text-[13.5px] text-neutral-700 leading-snug font-sans">
                        {feat.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Operational Focus Box */}
            <div className="rounded-md border border-neutral-200/90 bg-[#FAFBFD] p-4 sm:p-5">
              <p className="text-[13px] text-neutral-700 italic leading-relaxed font-serif">
                &ldquo;{current.testimonial.quote}&rdquo;
              </p>
              <div className="mt-2.5 pt-2 border-t border-neutral-200/60 flex items-center justify-between text-xs font-sans">
                <span className="font-bold text-neutral-900">{current.testimonial.author}</span>
                <span className="text-neutral-500">{current.testimonial.role}</span>
              </div>
            </div>

          </div>

          {/* Right Column: Interactive Live Simulation Box (7 cols) */}
          <div className="min-w-0 lg:col-span-7">
            <div className="rounded-md border border-neutral-200/90 bg-white shadow-md overflow-hidden flex flex-col">
              
              {/* Top: 3D Fluid Ribbon Graphic Header with Search Bar */}
              <div className="relative min-h-[100px] sm:min-h-[112px] flex items-center justify-center p-3.5 sm:p-4 overflow-hidden bg-gradient-to-r from-[#2c5252] via-[#8637EB] to-[#EA5E8F]">
                <img
                  src="/hero-fluid-ribbon.png"
                  alt="Axios Fluid Ribbon"
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none opacity-90"
                />
                
                {/* Frosted Glass Overlay */}
                <div className="absolute inset-0 bg-black/15 pointer-events-none" />

                {/* Central Floating Search Pill */}
                <div className="relative z-10 w-full max-w-[620px] bg-white/95 backdrop-blur-md rounded-md shadow-xl border border-white/80 p-3 sm:p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <span className="text-neutral-400 font-medium text-base leading-none">+</span>
                    <span className="text-[12.5px] sm:text-[13px] text-neutral-800 font-sans truncate">
                      {current.demo.query}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-neutral-400">
                    <div className="w-6 h-6 rounded-md bg-neutral-100 flex items-center justify-center text-neutral-600">
                      <Search size={12} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom: Generated Live AI Answer & Actions */}
              <div className="p-4 sm:p-5 bg-[#FAFBFD]/60 flex-1">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={current.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    {/* Header */}
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-neutral-200/70 pb-3">
                      <div className="flex min-w-0 items-start gap-2">
                        <AxiosMark size={26} badge />
                        <h4 className="min-w-0 break-words text-[14px] font-bold text-neutral-900 font-sans">
                          {current.demo.outputTitle}
                        </h4>
                      </div>
                      <span className="text-[10.5px] font-mono font-medium text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded-md border border-neutral-200">
                        Illustrative Workflow Preview
                      </span>
                    </div>

                    {/* Summary Text */}
                    <p className="text-[13px] text-neutral-700 leading-relaxed font-sans bg-white p-3 rounded-md border border-neutral-200/80 shadow-2xs">
                      {current.demo.outputSummary}
                    </p>

                    {/* Affected Roles Grid */}
                    <div>
                      <span className="text-[10px] font-mono text-neutral-400 uppercase tracking-wider block mb-1.5 font-semibold">
                        Impacted Roles &amp; Teams
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {current.demo.affectedRoles.map((role, rIdx) => (
                          <span
                            key={rIdx}
                            className="px-2.5 py-0.5 rounded-md bg-neutral-100 text-neutral-800 text-[11.5px] font-medium font-sans border border-neutral-200"
                          >
                            {role}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Action Items Checklist */}
                    <div>
                      <span className="text-[10px] font-mono text-neutral-400 uppercase tracking-wider block mb-1.5 font-semibold">
                        Suggested Next Steps
                      </span>
                      <div className="space-y-1.5">
                        {current.demo.actionItems.map((act, aIdx) => (
                          <div
                            key={aIdx}
                            className="flex items-center gap-2 text-[12.5px] text-neutral-800 bg-white p-2 rounded-md border border-neutral-200/70 font-sans"
                          >
                            <CheckCircle2 size={14} className="text-[#2c5252] shrink-0" />
                            <span>{act}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Citations / Provenance */}
                    <div className="pt-2 border-t border-neutral-200/70 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-neutral-500 font-mono text-[10.5px] flex-wrap">
                        <span>Citations:</span>
                        {current.demo.citations.map((cite, cIdx) => (
                          <span key={cIdx} className="underline text-neutral-700">
                            {cite.name} ({cite.app})
                          </span>
                        ))}
                      </div>
                      <span className="text-[10.5px] font-mono text-neutral-400 shrink-0">
                        Illustrative sample
                      </span>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

            </div>
          </div>

        </div>

      </div>
    </section>
  );
}
