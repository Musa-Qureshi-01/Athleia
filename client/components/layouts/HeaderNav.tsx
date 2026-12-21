"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, ChevronDown, ArrowRight, ExternalLink, MessagesSquare, Zap, Shield, Layers, Database, Users, Building2, FileText, Compass, Cpu, BarChart2, Lock, GitBranch, Network, ListChecks, BookOpen, HelpCircle, Briefcase, Menu, X, PanelsTopLeft, LogOut, User } from "lucide-react";
import { useAuthSession } from "@/lib/auth";

export function Navbar() {
  const { isAuthenticated, user, signOut } = useAuthSession();
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchVal, setSearchVal] = useState("");

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchVal.trim();
    if (!q) return;

    const token = typeof window !== "undefined" ? localStorage.getItem("axios_token") : null;
    if (token) {
      window.location.href = `/workspace/search?q=${encodeURIComponent(q)}`;
    } else {
      window.location.href = `/login?redirect=${encodeURIComponent(`/workspace/search?q=${q}`)}&q=${encodeURIComponent(q)}`;
    }
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-neutral-200 transition-all font-sans select-none">
      <div className="max-w-[1120px] mx-auto border-x border-neutral-200 px-5 lg:px-8 h-[72px] flex items-center justify-between gap-4">

        {/* Left Side: Brand Logo + Desktop Nav Links */}
        <div className="flex items-center gap-6 xl:gap-8 h-full">

          {/* Pure Brand Wordmark */}
          <Link href="/" className="flex items-center group select-none shrink-0">
            <span className="text-[30px] font-bold tracking-[-0.04em] text-[#2c5252] font-sans lowercase leading-none hover:opacity-90 transition-opacity">
              axios
            </span>
          </Link>

          {/* Desktop Nav Items */}
          <nav className="hidden lg:flex items-center gap-5 xl:gap-7 font-sans h-full">

            {/* 1. Product Mega-Menu (Exact Match to Screenshot 8b4085e4) */}
            <div
              className="relative h-full flex items-center"
              onMouseEnter={() => setActiveMenu("product")}
              onMouseLeave={() => setActiveMenu(null)}
            >
              <button
                className={`flex items-center gap-1.5 py-2 text-[14px] font-medium transition-colors cursor-pointer ${activeMenu === "product" ? "text-black font-semibold" : "text-[#111827] hover:text-[#2c5252]"
                  }`}
              >
                <span>Product</span>
                <ChevronDown size={11} className={`transition-transform duration-200 opacity-60 ${activeMenu === "product" ? "rotate-180" : ""}`} />
              </button>

              {/* Zero-gap bridge wrapper */}
              {activeMenu === "product" && (
                <div className="absolute top-[calc(100%-4px)] left-0 pt-2 z-50">
                  <div className="w-[960px] bg-white rounded-lg border border-neutral-200/90 shadow-[0_25px_60px_rgba(0,0,0,0.12)] p-6 overflow-hidden font-sans">
                    <div className="grid grid-cols-12 gap-8 items-stretch">

                      {/* Left Column: Platform Overview Card + Foundation Tree (4 cols) */}
                      <div className="col-span-4 border-r border-neutral-100 pr-6 flex flex-col justify-between">
                        <div>
                          {/* Banner Card with 3D Fluid Ribbon Background */}
                          <Link
                            href="/products/workforce-copilot"
                            className="block rounded-md overflow-hidden border border-neutral-200/80 mb-6 bg-gradient-to-r from-[#2c5252]/15 via-[#8637EB]/15 to-[#EA5E8F]/15 hover:shadow-md transition-all group/card relative"
                          >
                            <div className="h-24 w-full relative overflow-hidden flex items-end p-3.5 bg-gradient-to-tr from-[#2c5252] via-[#8637EB] to-[#EA5E8F]">
                              <img
                                src="/hero-fluid-ribbon.png"
                                alt="Platform Ribbon"
                                className="absolute inset-0 w-full h-full object-cover opacity-85 group-hover/card:scale-105 transition-transform duration-500"
                              />
                              <div className="relative z-10 text-white">
                                <h4 className="text-base font-bold tracking-tight leading-snug">
                                  Platform overview
                                </h4>
                                <p className="text-[11px] text-white/80">
                                  See how Axios works.
                                </p>
                              </div>
                            </div>
                          </Link>

                          {/* Built for enterprise AI tree */}
                          <div className="space-y-4">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block font-semibold">
                              BUILT FOR ENTERPRISE AI.
                            </span>

                            <div className="space-y-3.5 text-xs">
                              {/* Enterprise Context */}
                              <div>
                                <Link href="/enterprise-context" className="group/link flex items-center justify-between font-semibold text-neutral-900 hover:text-[#2c5252] transition-colors">
                                  <div className="flex items-center gap-1.5">
                                    <ListChecks size={13} className="text-neutral-400 group-hover/link:text-[#2c5252]" />
                                    <span>Axios Enterprise Context</span>
                                  </div>
                                  <ArrowRight size={11} className="opacity-0 group-hover/link:opacity-100 transition-opacity" />
                                </Link>
                                <span className="text-[11px] text-neutral-400 block pl-5 mt-0.5">Ground AI in company context</span>
                                <Link href="/enterprise-context" className="pl-5 text-neutral-500 hover:text-black block text-[11px] mt-1 transition-colors">
                                  └── Connectors &amp; actions
                                </Link>
                              </div>

                              {/* APIs */}
                              <div>
                                <Link href="/api-docs" className="font-semibold text-neutral-900 hover:text-[#2c5252] flex items-center gap-1.5 transition-colors">
                                  <Zap size={13} className="text-neutral-400" />
                                  <span>APIs</span>
                                </Link>
                                <Link href="/api-docs" className="pl-5 text-neutral-500 hover:text-black block text-[11px] mt-0.5 transition-colors">
                                  └── API lookbook
                                </Link>
                              </div>

                              {/* Protect */}
                              <div>
                                <Link href="/products/compliance-intelligence" className="font-semibold text-neutral-900 hover:text-[#2c5252] flex items-center gap-1.5 transition-colors">
                                  <Shield size={13} className="text-neutral-400" />
                                  <span>Axios Protect</span>
                                </Link>
                              </div>

                              {/* Intelligence */}
                              <div>
                                <Link href="/products/workforce-copilot" className="font-semibold text-neutral-900 hover:text-[#2c5252] flex items-center gap-1.5 transition-colors">
                                  <Cpu size={13} className="text-neutral-400" />
                                  <span>Axios Intelligence</span>
                                </Link>
                                <div className="pl-5 space-y-0.5 text-neutral-500 text-[11px] mt-1">
                                  <Link href="/products/workforce-copilot" className="block hover:text-black transition-colors">├── Auto routing</Link>
                                  <Link href="/products/workforce-copilot" className="block hover:text-black transition-colors">├── Model hub</Link>
                                  <Link href="/products/compliance-intelligence" className="block hover:text-black transition-colors">├── Usage controls</Link>
                                  <Link href="/api-docs" className="block hover:text-black transition-colors">└── AI gateway</Link>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Middle Column: Workforce Copilot (4 cols) */}
                      <div className="col-span-4 flex flex-col justify-between">
                        <div>
                          {/* Assistant Header */}
                          <div className="flex items-center gap-2.5 mb-5 pb-3 border-b border-neutral-100">
                            <MessagesSquare size={20} strokeWidth={1.5} aria-hidden="true" className="shrink-0 text-neutral-600" />
                            <div>
                              <h4 className="text-[14px] font-bold text-neutral-900 leading-tight">
                                Workforce Copilot
                              </h4>
                              <p className="text-[11px] text-neutral-500">
                                Plant &amp; Operations AI Assistant
                              </p>
                            </div>
                          </div>

                          {/* Assistant Links with Slide Animation */}
                          <div className="space-y-1 text-[13px]">
                            <Link href="/products/workforce-copilot" className="group/item flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-neutral-50 transition-all duration-150">
                              <Search size={14} className="text-neutral-400 group-hover/item:text-[#2c5252]" />
                              <span className="text-neutral-700 group-hover/item:text-black group-hover/item:translate-x-1 transition-all">Natural language SOP search</span>
                            </Link>
                            <Link href="/products/ingestion-pipeline" className="group/item flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-neutral-50 transition-all duration-150">
                              <FileText size={14} className="text-neutral-400 group-hover/item:text-[#2c5252]" />
                              <span className="text-neutral-700 group-hover/item:text-black group-hover/item:translate-x-1 transition-all">P&amp;ID instrument tag locator</span>
                            </Link>
                            <Link href="/products/workforce-copilot" className="group/item flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-neutral-50 transition-all duration-150">
                              <Zap size={14} className="text-neutral-400 group-hover/item:text-[#2c5252]" />
                              <span className="text-neutral-700 group-hover/item:text-black group-hover/item:translate-x-1 transition-all">Emergency isolation runbooks</span>
                            </Link>
                            <Link href="/products/maintenance-intelligence" className="group/item flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-neutral-50 transition-all duration-150">
                              <BarChart2 size={14} className="text-neutral-400 group-hover/item:text-[#2c5252]" />
                              <span className="text-neutral-700 group-hover/item:text-black group-hover/item:translate-x-1 transition-all">Vibration telemetry alerts</span>
                            </Link>
                            <Link href="/products/workforce-copilot" className="group/item flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-neutral-50 transition-all duration-150">
                              <Compass size={14} className="text-neutral-400 group-hover/item:text-[#2c5252]" />
                              <span className="text-neutral-700 group-hover/item:text-black group-hover/item:translate-x-1 transition-all">Step-level citation provenance</span>
                            </Link>
                          </div>
                        </div>
                      </div>

                      {/* Right Column: Safety & Compliance Core (4 cols) */}
                      <div className="col-span-4 flex flex-col justify-between">
                        <div>
                          {/* Compliance Header */}
                          <div className="flex items-center gap-2.5 mb-5 pb-3 border-b border-neutral-100">
                            <div className="w-8 h-8 rounded-lg bg-black text-white flex items-center justify-center shrink-0 shadow-xs">
                              <Shield size={16} />
                            </div>
                            <div>
                              <h4 className="text-[14px] font-bold text-neutral-900 leading-tight">
                                Compliance Core
                              </h4>
                              <p className="text-[11px] text-neutral-500">
                                Safety &amp; Regulatory Auditing
                              </p>
                            </div>
                          </div>

                          {/* Compliance Links with Slide Animation */}
                          <div className="space-y-1 text-[13px]">
                            <Link href="/products/compliance-intelligence" className="group/item flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-neutral-50 transition-all duration-150">
                              <Layers size={14} className="text-neutral-400 group-hover/item:text-[#2c5252]" />
                              <span className="text-neutral-700 group-hover/item:text-black group-hover/item:translate-x-1 transition-all">Regulatory &amp; OSHA scanner</span>
                            </Link>
                            <Link href="/products/compliance-intelligence" className="group/item flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-neutral-50 transition-all duration-150">
                              <GitBranch size={14} className="text-neutral-400 group-hover/item:text-[#2c5252]" />
                              <span className="text-neutral-700 group-hover/item:text-black group-hover/item:translate-x-1 transition-all">ASME &amp; API 570 piping checks</span>
                            </Link>
                            <Link href="/products/compliance-intelligence" className="group/item flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-neutral-50 transition-all duration-150">
                              <Lock size={14} className="text-neutral-400 group-hover/item:text-[#2c5252]" />
                              <span className="text-neutral-700 group-hover/item:text-black group-hover/item:translate-x-1 transition-all">Organizational RBAC &amp; tenant isolation</span>
                            </Link>
                            <Link href="/products/compliance-intelligence" className="group/item flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-neutral-50 transition-all duration-150">
                              <FileText size={14} className="text-neutral-400 group-hover/item:text-[#2c5252]" />
                              <span className="text-neutral-700 group-hover/item:text-black group-hover/item:translate-x-1 transition-all">Citation &amp; compliance review</span>
                            </Link>
                          </div>
                        </div>
                      </div>

                    </div>

                    {/* Bottom Strip across Columns 2 & 3: Warm Cream Bar with Axios Product */}
                    <div className="mt-6 pt-3.5 border-t border-neutral-100 flex items-center gap-3 bg-[#FAF8F5] -mx-6 -mb-6 p-4 rounded-b-lg">
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-neutral-200 text-neutral-700">
                        Personal workspace
                      </span>
                      <span className="text-xs font-bold text-neutral-900">
                        Personal workspace
                      </span>
                      <span className="text-xs text-neutral-500">
                        — Explore hybrid document search, grounded reasoning, and industrial asset workflows.
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Platform Mega-Menu (Professional Architecture & Services Grid) */}
            <div
              className="relative h-full flex items-center"
              onMouseEnter={() => setActiveMenu("platform")}
              onMouseLeave={() => setActiveMenu(null)}
            >
              <button
                className={`flex items-center gap-1.5 py-2 text-[14px] font-medium transition-colors cursor-pointer ${activeMenu === "platform" ? "text-black font-semibold" : "text-[#111827] hover:text-[#2c5252]"
                  }`}
              >
                <span>Platform</span>
                <ChevronDown size={11} className={`transition-transform duration-200 opacity-60 ${activeMenu === "platform" ? "rotate-180" : ""}`} />
              </button>

              {activeMenu === "platform" && (
                <div className="absolute top-[calc(100%-4px)] -left-20 pt-2 z-50">
                  <div className="w-[780px] bg-white rounded-lg border border-neutral-200/90 shadow-[0_25px_60px_rgba(0,0,0,0.12)] p-6 font-sans">
                    <div className="grid grid-cols-12 gap-6">
                      <div className="col-span-7 flex flex-col justify-between">
                        <div>
                          <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block font-semibold mb-3">
                            AXIOS PLATFORM ARCHITECTURE
                          </span>

                          <div className="grid grid-cols-3 gap-2.5 p-3 rounded-md bg-neutral-50/80 border border-neutral-200/70 mb-4">
                            <Link href="/api-docs" className="flex flex-col items-start gap-1 p-2.5 bg-white rounded-md border border-neutral-200/60 hover:border-[#2c5252]/40 transition-colors shadow-2xs">
                              <div className="flex items-center gap-1.5 text-[#2c5252] font-bold text-[11px]">
                                <Zap size={13} />
                                <span>API Gateway</span>
                              </div>
                              <span className="text-[10px] font-mono text-neutral-400">Rate Limit &amp; Proxy</span>
                            </Link>
                            <Link href="/products/ingestion-pipeline" className="flex flex-col items-start gap-1 p-2.5 bg-white rounded-md border border-neutral-200/60 hover:border-[#2c5252]/40 transition-colors shadow-2xs">
                              <div className="flex items-center gap-1.5 text-neutral-900 font-bold text-[11px]">
                                <Search size={13} className="text-[#2c5252]" />
                                <span>Hybrid Search</span>
                              </div>
                              <span className="text-[10px] font-mono text-neutral-400">Vector + BM25</span>
                            </Link>
                            <Link href="/products/workforce-copilot" className="flex flex-col items-start gap-1 p-2.5 bg-white rounded-md border border-neutral-200/60 hover:border-[#2c5252]/40 transition-colors shadow-2xs">
                              <div className="flex items-center gap-1.5 text-neutral-900 font-bold text-[11px]">
                                <MessagesSquare size={13} className="text-[#2c5252]" />
                                <span>Reasoning</span>
                              </div>
                              <span className="text-[10px] font-mono text-neutral-400">Cited Synthesis</span>
                            </Link>
                            <Link href="/products/ingestion-pipeline" className="flex flex-col items-start gap-1 p-2.5 bg-white rounded-md border border-neutral-200/60 hover:border-[#2c5252]/40 transition-colors shadow-2xs">
                              <div className="flex items-center gap-1.5 text-neutral-900 font-bold text-[11px]">
                                <Database size={13} className="text-[#2c5252]" />
                                <span>Ingestion</span>
                              </div>
                              <span className="text-[10px] font-mono text-neutral-400">Specs &amp; P&amp;IDs</span>
                            </Link>
                            <Link href="/enterprise-context" className="flex flex-col items-start gap-1 p-2.5 bg-white rounded-md border border-neutral-200/60 hover:border-[#2c5252]/40 transition-colors shadow-2xs">
                              <div className="flex items-center gap-1.5 text-neutral-900 font-bold text-[11px]">
                                <Network size={13} className="text-[#2c5252]" />
                                <span>Knowledge</span>
                              </div>
                              <span className="text-[10px] font-mono text-neutral-400">Asset Graph</span>
                            </Link>
                            <Link href="/security" className="flex flex-col items-start gap-1 p-2.5 bg-white rounded-md border border-neutral-200/60 hover:border-[#2c5252]/40 transition-colors shadow-2xs">
                              <div className="flex items-center gap-1.5 text-neutral-900 font-bold text-[11px]">
                                <Shield size={13} className="text-[#2c5252]" />
                                <span>RBAC &amp; RLS</span>
                              </div>
                              <span className="text-[10px] font-mono text-neutral-400">WorkOS Identity</span>
                            </Link>
                          </div>

                          <div className="space-y-1 text-xs">
                            <Link href="/platform" className="group/link flex items-start gap-3 p-2 rounded-md hover:bg-neutral-50 transition-all">
                              <div className="w-8 h-8 rounded-md bg-blue-50 text-[#2c5252] flex items-center justify-center shrink-0 mt-0.5">
                                <Layers size={16} />
                              </div>
                              <div>
                                <h4 className="font-bold text-neutral-900 group-hover/link:text-[#2c5252] group-hover/link:translate-x-1 transition-all flex items-center gap-1">
                                  Platform Architecture Overview <ArrowRight size={11} />
                                </h4>
                                <p className="text-neutral-500 text-[11px] leading-relaxed">
                                  See how Axios microservices, retrieval pipelines, and tenant isolation fit together.
                                </p>
                              </div>
                            </Link>
                          </div>
                        </div>
                      </div>

                      <div className="col-span-5 p-5 rounded-md border border-neutral-200 bg-[#FAFBFD] flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2c5252] bg-blue-100/60 px-2 py-0.5 rounded">
                            EVALUATION WORKSPACE
                          </span>
                          <h4 className="text-sm font-bold text-neutral-900 mt-3 leading-snug">
                            Test Axios in an isolated evaluation workspace.
                          </h4>
                          <p className="text-xs text-neutral-600 mt-2 leading-relaxed">
                            Explore hybrid search, source-attributed answers, and organizational access boundaries without touching production data.
                          </p>
                        </div>
                        <Link href="/login" className="mt-4 text-xs font-semibold text-[#2c5252] hover:text-[#224141] inline-flex items-center gap-1">
                          Open your personal workspace &rarr;
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Solutions Mega-Menu */}
            <div
              className="relative h-full flex items-center"
              onMouseEnter={() => setActiveMenu("solutions")}
              onMouseLeave={() => setActiveMenu(null)}
            >
              <button
                className={`flex items-center gap-1.5 py-2 text-[14px] font-medium transition-colors cursor-pointer ${activeMenu === "solutions" ? "text-black font-semibold" : "text-[#111827] hover:text-[#2c5252]"
                  }`}
              >
                <span>Solutions</span>
                <ChevronDown size={11} className={`transition-transform duration-200 opacity-60 ${activeMenu === "solutions" ? "rotate-180" : ""}`} />
              </button>

              {activeMenu === "solutions" && (
                <div className="absolute top-[calc(100%-4px)] -left-32 pt-2 z-50">
                  <div className="w-[840px] bg-white rounded-lg border border-neutral-200/90 shadow-[0_25px_60px_rgba(0,0,0,0.12)] p-6 font-sans">
                    <div className="grid grid-cols-12 gap-8">
                      <div className="col-span-4 border-r border-neutral-100 pr-4">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block font-semibold mb-3">
                          BY DEPARTMENT
                        </span>
                        <div className="space-y-1.5 text-xs">
                          {["Engineering", "Plant Operations", "Customer Support", "Sales & Solutions", "IT & Security", "People & HR"].map((dept, i) => (
                            <Link key={i} href="/#solutions" className="group/dept flex items-center justify-between py-1 px-2 -mx-2 rounded hover:bg-neutral-50 text-neutral-700 hover:text-black transition-all">
                              <span className="group-hover/dept:translate-x-1 transition-transform">{dept}</span>
                              <ArrowRight size={11} className="opacity-0 group-hover/dept:opacity-100 transition-opacity" />
                            </Link>
                          ))}
                        </div>
                      </div>

                      <div className="col-span-4 border-r border-neutral-100 pr-4">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block font-semibold mb-3">
                          BY INDUSTRY
                        </span>
                        <div className="space-y-1.5 text-xs">
                          {["Manufacturing & EPC", "Financial Services", "Healthcare & Pharma", "High-Tech & SaaS", "Energy & Utilities", "Consulting & Advisory"].map((ind, i) => (
                            <Link key={i} href="/#solutions" className="group/ind flex items-center justify-between py-1 px-2 -mx-2 rounded hover:bg-neutral-50 text-neutral-700 hover:text-black transition-all">
                              <span className="group-hover/ind:translate-x-1 transition-transform">{ind}</span>
                              <ArrowRight size={11} className="opacity-0 group-hover/ind:opacity-100 transition-opacity" />
                            </Link>
                          ))}
                        </div>
                      </div>

                      <div className="col-span-4 p-5 rounded-md border border-neutral-200 bg-[#FAFBFD] flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2c5252] bg-blue-100/60 px-2 py-0.5 rounded">
                            ARCHITECTURE GUIDE
                          </span>
                          <h4 className="text-sm font-bold text-neutral-900 mt-3 leading-snug">
                            Grounded AI for Industrial Operations
                          </h4>
                          <p className="text-xs text-neutral-600 mt-2 leading-relaxed">
                            How hybrid semantic and keyword retrieval connects P&amp;IDs, SOPs, and maintenance history with organizational access controls.
                          </p>
                        </div>
                        <Link href="/platform" className="mt-4 text-xs font-semibold text-[#2c5252] hover:text-[#224141] inline-flex items-center gap-1">
                          Explore platform &rarr;
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Resources Mega-Menu */}
            <div
              className="relative h-full flex items-center"
              onMouseEnter={() => setActiveMenu("resources")}
              onMouseLeave={() => setActiveMenu(null)}
            >
              <button
                className={`flex items-center gap-1.5 py-2 text-[14px] font-medium transition-colors cursor-pointer ${activeMenu === "resources" ? "text-black font-semibold" : "text-[#111827] hover:text-[#2c5252]"
                  }`}
              >
                <span>Resources</span>
                <ChevronDown size={11} className={`transition-transform duration-200 opacity-60 ${activeMenu === "resources" ? "rotate-180" : ""}`} />
              </button>

              {activeMenu === "resources" && (
                <div className="absolute top-[calc(100%-4px)] -left-48 pt-2 z-50">
                  <div className="w-[820px] bg-white rounded-lg border border-neutral-200/90 shadow-[0_25px_60px_rgba(0,0,0,0.12)] p-6 font-sans">
                    <div className="grid grid-cols-12 gap-8">
                      <div className="col-span-4 border-r border-neutral-100 pr-4">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block font-semibold mb-3">
                          LEARN &amp; EXPLORE
                        </span>
                        <div className="space-y-1.5 text-xs">
                          {[
                            { name: "Architecture & Guides", href: "/resources" },
                            { name: "Enterprise Context", href: "/enterprise-context" },
                            { name: "Platform Overview", href: "/platform" },
                            { name: "Personal workspace", href: "/login" },
                          ].map((res, i) => (
                            <Link key={i} href={res.href} className="group/res flex items-center justify-between py-1 px-2 -mx-2 rounded hover:bg-neutral-50 text-neutral-700 hover:text-black transition-all">
                              <span className="group-hover/res:translate-x-1 transition-transform">{res.name}</span>
                              <ArrowRight size={11} className="opacity-0 group-hover/res:opacity-100 transition-opacity" />
                            </Link>
                          ))}
                        </div>
                      </div>

                      <div className="col-span-4 border-r border-neutral-100 pr-4">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block font-semibold mb-3">
                          DEVELOPERS &amp; GOVERNANCE
                        </span>
                        <div className="space-y-1.5 text-xs">
                          {[
                            { name: "API Reference", href: "/api-reference" },
                            { name: "Security Architecture", href: "/security" },
                            { name: "Privacy Policy", href: "/privacy" },
                            { name: "Terms of Service", href: "/terms" },
                          ].map((dev, i) => (
                            <Link key={i} href={dev.href} className="group/dev flex items-center justify-between py-1 px-2 -mx-2 rounded hover:bg-neutral-50 text-neutral-700 hover:text-black transition-all">
                              <span className="group-hover/dev:translate-x-1 transition-transform">{dev.name}</span>
                              <ArrowRight size={11} className="opacity-0 group-hover/dev:opacity-100 transition-opacity" />
                            </Link>
                          ))}
                        </div>
                      </div>

                      <div className="col-span-4 p-5 rounded-md border border-neutral-200 bg-[#FAFBFD] flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2c5252] bg-blue-100/60 px-2 py-0.5 rounded">
                            EVALUATION
                          </span>
                          <h4 className="text-sm font-bold text-neutral-900 mt-3 leading-snug">
                            Open your personal workspace
                          </h4>
                          <p className="text-xs text-neutral-600 mt-2 leading-relaxed">
                            Test grounded search, citation provenance, and industrial knowledge workflows in a dedicated preview environment.
                          </p>
                        </div>
                        <Link href="/login" className="mt-4 text-xs font-semibold text-[#2c5252] hover:text-[#224141] inline-flex items-center gap-1">
                          Open your personal workspace &rarr;
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 5. Company Dropdown matching Glean Screenshot */}
            <div
              className="relative h-full flex items-center"
              onMouseEnter={() => setActiveMenu("company")}
              onMouseLeave={() => setActiveMenu(null)}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setActiveMenu(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setActiveMenu(null);
                  event.currentTarget.querySelector("button")?.focus();
                }
              }}
            >
              <button
                aria-expanded={activeMenu === "company"}
                onClick={() => setActiveMenu("company")}
                className={`flex items-center gap-1.5 py-2 text-[14px] font-medium transition-colors cursor-pointer ${activeMenu === "company" ? "text-black font-semibold" : "text-[#111827] hover:text-[#2c5252]"
                  }`}
              >
                <span>Company</span>
                <ChevronDown size={11} className={`transition-transform duration-200 opacity-60 ${activeMenu === "company" ? "rotate-180" : ""}`} />
              </button>

              {activeMenu === "company" && (
                <div className="absolute top-[calc(100%-4px)] -left-6 pt-2 z-50">
                  <div className="w-56 bg-white rounded-lg border border-neutral-200/90 shadow-[0_20px_50px_rgba(0,0,0,0.12)] p-2 font-sans flex flex-col gap-0.5">
                    {[
                      { name: "About us", href: "/about" },
                      { name: "Axios on Axios", href: "/axios-on-axios" },
                      { name: "Story", href: "/story" },
                      { name: "Culture", href: "/culture" },
                      { name: "Careers", href: "/careers" },
                      { name: "Documentation", href: "/docs" },
                      { name: "API Reference", href: "/api-reference" },
                    ].map((item, idx) => (
                      <Link
                        key={idx}
                        href={item.href}
                        className="group flex items-center justify-between px-3.5 py-2.5 rounded-md text-[13.5px] font-medium text-neutral-700 hover:text-black hover:bg-neutral-50 transition-all"
                      >
                        <span className="group-hover:translate-x-1 transition-transform">{item.name}</span>
                        <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 text-[#2c5252] transition-opacity" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

          </nav>
        </div>

        {/* Right Side: Search Bar + Sign In + Get a Demo */}
        <div className="flex items-center gap-4 sm:gap-6 font-sans">

          {/* Search Trigger Input */}
          <form
            onSubmit={handleSearchSubmit}
            className="hidden md:flex items-center gap-2 h-9 px-3 rounded-md border border-neutral-200 bg-neutral-50/70 hover:bg-neutral-100/80 transition-colors w-40 lg:w-48 text-xs text-neutral-500"
          >
            <Search size={14} className="text-neutral-400 shrink-0" />
            <input
              type="text"
              value={searchVal}
              onChange={(e) => setSearchVal(e.target.value)}
              placeholder="Search"
              className="bg-transparent border-none outline-none w-full text-neutral-800 placeholder:text-neutral-400 text-xs"
            />
          </form>

          {/* Auth State Aware Navigation Controls */}
          {isAuthenticated ? (
            <>
              {/* Dashboard Link for logged in user */}
              <Link
                href="/workspace"
                className="hidden items-center gap-2 rounded-md text-[14px] font-semibold text-brand transition-colors hover:text-brand-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand sm:inline-flex"
              >
                <span className="inline-flex size-7 items-center justify-center rounded-md bg-brand-muted">
                  <PanelsTopLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span>Dashboard</span>
              </Link>

              {/* Primary Workspace CTA Button */}
              <Link
                href="/workspace"
                className="h-9 px-3.5 sm:px-4.5 rounded-lg text-[13px] sm:text-[13.5px] font-semibold bg-[#2c5252] hover:bg-[#224141] text-white transition-all duration-150 flex items-center justify-center shadow-xs cursor-pointer whitespace-nowrap gap-1.5"
              >
                <span>Go to Dashboard</span>
                <ArrowRight size={13} />
              </Link>
            </>
          ) : (
            <>
              {/* Sign In Link (hidden on small mobile to save space) */}
              <Link
                href="/login"
                className="hidden sm:inline-block text-[14px] font-medium text-neutral-700 hover:text-black transition-colors"
              >
                Sign in
              </Link>

              {/* Boxy CTA Button with healthy roundness */}
              <Link
                href="/get-a-demo"
                className="h-9 px-3.5 sm:px-4.5 rounded-lg text-[13px] sm:text-[13.5px] font-semibold bg-black hover:bg-neutral-800 text-white transition-all duration-150 flex items-center justify-center shadow-xs cursor-pointer whitespace-nowrap"
              >
                Get a demo
              </Link>
            </>
          )}

          {/* Mobile Hamburger Toggle (Visible on < lg) */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden w-9 h-9 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-700 hover:text-black hover:bg-neutral-50 transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

        </div>

      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-neutral-200 bg-white px-6 py-6 font-sans space-y-6 shadow-xl animate-in slide-in-from-top-2 duration-200">
          
          <div className="space-y-4">
            <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 font-semibold block">
              PRODUCTS
            </span>
            <div className="space-y-2.5 text-sm">
              <Link
                href="/products/workforce-copilot"
                onClick={() => setMobileMenuOpen(false)}
                className="block font-medium text-neutral-800 hover:text-[#2c5252] transition-colors"
              >
                Workforce Copilot
              </Link>
              <Link
                href="/products/compliance-intelligence"
                onClick={() => setMobileMenuOpen(false)}
                className="block font-medium text-neutral-800 hover:text-[#2c5252] transition-colors"
              >
                Compliance Core
              </Link>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-neutral-100">
            <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 font-semibold block">
              COMPANY
            </span>
            <div className="space-y-2.5 text-sm">
              <Link
                href="/about"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-neutral-700 hover:text-[#2c5252] transition-colors"
              >
                About us
              </Link>
              <Link
                href="/axios-on-axios"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-neutral-700 hover:text-[#2c5252] transition-colors"
              >
                Axios on Axios
              </Link>
              <Link
                href="/story"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-neutral-700 hover:text-[#2c5252] transition-colors"
              >
                Story
              </Link>
              <Link
                href="/culture"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-neutral-700 hover:text-[#2c5252] transition-colors"
              >
                Culture
              </Link>
              <Link
                href="/careers"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-neutral-700 hover:text-[#2c5252] font-semibold transition-colors"
              >
                Careers
              </Link>
              <Link
                href="/docs"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-neutral-700 hover:text-[#2c5252] transition-colors"
              >
                Documentation
              </Link>
              <Link
                href="/api-reference"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-neutral-700 hover:text-[#2c5252] transition-colors"
              >
                API Reference
              </Link>
            </div>
          </div>

          {isAuthenticated ? (
            <div className="pt-4 border-t border-neutral-100 flex flex-col gap-3">
              <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-200/80 flex items-center justify-between">
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-neutral-900">{user?.fullName || "Axios Member"}</span>
                  <span className="text-[11px] text-neutral-500">{user?.organization || "Axios Enterprise"}</span>
                </div>
                <button
                  onClick={() => { signOut(); setMobileMenuOpen(false); }}
                  className="text-[11px] font-medium text-red-600 hover:text-red-700 flex items-center gap-1 cursor-pointer"
                >
                  <LogOut size={12} />
                  <span>Sign out</span>
                </button>
              </div>
              <Link
                href="/workspace"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full h-10 rounded-lg bg-[#2c5252] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#224141] transition-colors shadow-xs"
              >
                <PanelsTopLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Go to Dashboard</span>
              </Link>
            </div>
          ) : (
            <div className="pt-4 border-t border-neutral-100 flex flex-col gap-3">
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full h-10 rounded-lg border border-neutral-200 text-sm font-semibold text-neutral-800 flex items-center justify-center hover:bg-neutral-50 transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/get-a-demo"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full h-10 rounded-lg bg-black text-white text-sm font-semibold flex items-center justify-center hover:bg-neutral-800 transition-colors"
              >
                Get a demo
              </Link>
            </div>
          )}

        </div>
      )}
    </header>
  );
}
