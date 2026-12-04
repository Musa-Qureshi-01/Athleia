"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Minus, ArrowRight, HelpCircle } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface FAQItem {
  id: string;
  question: string;
  answer: string;
  category: string;
}

const FAQS: FAQItem[] = [
  {
    id: "faq-what-is-axios",
    category: "Platform Overview",
    question: "What is Axios and what problems is it built to solve?",
    answer:
      "Axios is an Enterprise and Industrial Work AI platform designed to connect fragmented organizational knowledge, technical specifications, P&ID documentation, maintenance history, and operational procedures into a unified, permission-aware intelligence layer.",
  },
  {
    id: "faq-retrieval",
    category: "Architecture & Retrieval",
    question: "How does Axios retrieve and ground answers in company documents?",
    answer:
      "Axios uses a hybrid retrieval pipeline combining dense semantic vector search with BM25 exact keyword matching and Reciprocal Rank Fusion. Responses are synthesized from retrieved passages with explicit source citations pointing back to document names, sections, and pages.",
  },
  {
    id: "faq-permissions",
    category: "Security & Access Control",
    question: "How are organizational permissions and tenant boundaries enforced?",
    answer:
      "Organizational accounts are governed by WorkOS-backed identity authentication, Role-Based Access Control (RBAC), and Row-Level Security (RLS) tenant boundaries managed by the Axios Organizational Service so users only access resources within their authorized organization and role.",
  },
  {
    id: "faq-evaluation",
    category: "Evaluation Preview",
    question: "How does the Evaluation Preview (Sandbox) work?",
    answer:
      "Evaluation Preview provides an isolated sandbox workspace with bounded query quotas and separate session tokens. Evaluation accounts and public intake forms are stored separately from core organizational authentication and runtime tables.",
  },
  {
    id: "faq-industrial",
    category: "Industrial & Engineering Use Cases",
    question: "What industrial workflows does Axios focus on?",
    answer:
      "Axios focuses on engineering and asset knowledge discovery, maintenance diagnostics support, safety SOP and compliance review, and workforce assistance across industrial, manufacturing, energy, and technical operations teams.",
  },
  {
    id: "faq-status",
    category: "Current Availability",
    question: "Which capabilities are available today vs. under active development?",
    answer:
      "The core microservice architecture—including the API Gateway, hybrid retrieval, grounded reasoning, document ingestion, knowledge graph, compliance, maintenance, and dual auth services—is implemented for local and evaluation environments, while broader third-party connectors and production cloud hosting are in active development.",
  },
];

export function FAQSection() {
  const [openId, setOpenId] = useState<string | null>("faq-what-is-axios");

  const toggleItem = (id: string) => {
    setOpenId(openId === id ? null : id);
  };

  return (
    <section id="faqs" className="bg-[#FAFBFD] border-t border-neutral-200 font-sans overflow-hidden">
      <div className="max-w-[1120px] mx-auto border-x border-neutral-200 px-6 sm:px-10 lg:px-14 py-16 sm:py-20 lg:py-24">
        
        {/* Section Header */}
        <div className="max-w-3xl mb-12 sm:mb-16">
          <span className="text-[12px] font-mono font-bold text-[#2c5252] uppercase tracking-wider block mb-3">
            Frequently Asked Questions
          </span>
          <h2 className="text-[32px] sm:text-[44px] lg:text-[50px] font-bold tracking-[-0.035em] text-neutral-900 leading-[1.1] font-sans">
            Frequently asked questions about Axios.
          </h2>
          <p className="mt-4 text-base sm:text-lg text-neutral-600 leading-relaxed font-sans">
            Straightforward answers on Axios&apos;s architecture, hybrid retrieval, organizational permissions, and Evaluation Preview.
          </p>
        </div>

        {/* Boxed FAQ Accordion List with Sharp Boxy Corners */}
        <div className="rounded-md border border-neutral-200/90 bg-white overflow-hidden shadow-xs divide-y divide-neutral-200">
          {FAQS.map((faq) => {
            const isOpen = openId === faq.id;

            return (
              <div
                key={faq.id}
                className={cn(
                  "transition-colors duration-150",
                  isOpen ? "bg-[#FAFBFD]/60" : "bg-white hover:bg-neutral-50/50"
                )}
              >
                <button
                  onClick={() => toggleItem(faq.id)}
                  className="w-full p-6 sm:p-8 flex items-center justify-between gap-6 text-left cursor-pointer focus:outline-none"
                  aria-expanded={isOpen}
                >
                  <div className="flex items-center gap-4 sm:gap-6 flex-1">
                    <div className="w-7 h-7 rounded-full border border-neutral-300 flex items-center justify-center text-neutral-700 shrink-0 bg-white shadow-2xs">
                      {isOpen ? <Minus size={13} /> : <Plus size={13} />}
                    </div>
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block mb-1">
                        {faq.category}
                      </span>
                      <h3 className="text-base sm:text-lg font-bold text-neutral-900 font-sans tracking-tight">
                        {faq.question}
                      </h3>
                    </div>
                  </div>
                </button>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: "easeOut" }}
                      className="overflow-hidden"
                    >
                      <div className="px-6 pb-8 sm:px-14 sm:pb-8 pt-0 pl-16 sm:pl-20 text-[14.5px] sm:text-[15.5px] text-neutral-600 leading-relaxed font-sans">
                        <p>{faq.answer}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        {/* Additional Questions Card */}
        <div className="mt-8 p-6 rounded-md border border-neutral-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <HelpCircle size={20} className="text-[#2c5252] shrink-0" />
            <p className="text-sm font-medium text-neutral-800 font-sans">
              Have specific architecture, compliance, or security requirements?
            </p>
          </div>
          <Link
            href="/contact"
            className="text-xs font-semibold text-[#2c5252] hover:text-[#224141] inline-flex items-center gap-1 shrink-0"
          >
            Speak with an AI solutions architect <ArrowRight size={13} />
          </Link>
        </div>

      </div>
    </section>
  );
}
