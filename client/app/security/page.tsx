"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function SecurityCompliancePage() {
  const points = [
    { title: "Physical & Logical VPC Isolation", desc: "Axios deploys inside customer-dedicated VPCs or air-gapped on-premise industrial plant hardware." },
    { title: "Zero Model Training Retention", desc: "Models process prompts in memory with zero persistence, zero cache leakage, and zero weights retraining." },
    { title: "WorkOS Identity Layer", desc: "Organizational authentication integrates with WorkOS SSO, AuthKit, and corporate email/OTP flows." },
    { title: "Tenant-Scoped RLS Policies", desc: "Row-Level Security boundaries isolate organizational records so tenants cannot access cross-org data." },
    { title: "Source-Attributed Reasoning", desc: "Generated responses link back to retrieved document sections and pages for human verification." },
    { title: "Granular Role-Based Access (RBAC)", desc: "Enforces role-based permissions across organizational administrators, engineers, and members." },
    { title: "Gateway Rate Limiting & Resilience", desc: "Central API Gateway enforces per-window rate limits, circuit breakers, and security headers." },
    { title: "Isolated Personal workspace", desc: "Personal sessions use a separate WorkOS application and account-specific usage limits." },
    { title: "Form & Runtime Separation", desc: "Public demo, career, and contact tables have zero foreign keys to core auth or runtime tables." },
    { title: "Password & OTP Hashing", desc: "Corporate credentials and verification codes are hashed prior to database persistence." },
    { title: "Human-in-the-Loop Review", desc: "Industrial and safety workflows are designed to assist qualified engineers, not bypass human sign-off." },
    { title: "Security & Compliance Roadmap", desc: "Formal third-party security attestations and production hardening are planned for future milestones." },
  ];

  return (
    <div className="min-h-screen lg:h-screen lg:max-h-screen lg:overflow-hidden bg-[#FAF8F5] text-neutral-900 font-sans flex flex-col justify-between p-6 sm:p-10 lg:p-12 select-none selection:bg-[#2c5252]/15 selection:text-[#2c5252]">
      {/* Top Navigation */}
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-neutral-600 hover:text-black transition-colors"
        >
          <ArrowLeft size={15} />
          <span>Back to website</span>
        </Link>
      </div>

      {/* Main Content (Fits on a single page without scrolling) */}
      <div className="max-w-4xl w-full mx-auto my-auto py-4">
        <div className="mb-6 border-b border-neutral-200/80 pb-4">
          <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 font-semibold block mb-1">
            Axios Enterprise Governance
          </span>
          <h1 className="text-[26px] sm:text-[32px] font-bold text-neutral-900 tracking-[-0.03em] font-sans">
            Security &amp; Compliance Standards
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Technical security posture, infrastructure isolation, and regulatory compliance benchmarks.
          </p>
        </div>

        {/* 12 Concise Points in clean 2-column grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3.5 text-xs sm:text-[13px]">
          {points.map((pt, i) => (
            <div key={i} className="flex items-start gap-2.5">
              <span className="font-mono text-[11px] font-bold text-[#2c5252] shrink-0 mt-0.5">
                {String(i + 1).padStart(2, "0")}.
              </span>
              <div>
                <strong className="font-semibold text-neutral-900 block leading-snug">
                  {pt.title}
                </strong>
                <span className="text-neutral-600 leading-relaxed text-[11.5px] sm:text-xs">
                  {pt.desc}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Clean Minimalist Footer */}
      <div className="text-center text-[11px] text-neutral-400 pt-2 border-t border-neutral-200/60">
        <span>Axios Technologies, Inc. · Enterprise Security Office · Inquiries: </span>
        <a href="mailto:support.axiosai@gmail.com" className="text-neutral-600 hover:underline">
          support.axiosai@gmail.com
        </a>
      </div>
    </div>
  );
}
