"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function PrivacyPolicyPage() {
  const points = [
    { title: "Zero Customer Data Retention", desc: "Axios never retains customer search queries or document contents for foundation model training." },
    { title: "Isolated Data Perimeters", desc: "Every customer operates within a dedicated tenant sandbox with cryptographically isolated data boundaries." },
    { title: "Transport & Storage Security", desc: "Traffic and persisted data rely on standard TLS transport and managed database encryption controls." },
    { title: "Organizational Access Control", desc: "Identity and workspace access are governed by WorkOS-backed authentication and role-based permissions." },
    { title: "No Public Model Training", desc: "Organizational documents and evaluation prompts are kept within your configured environment." },
    { title: "Personal accounts", desc: "Personal account data and public intake forms are stored separately from organizational records." },
    { title: "Role-Based Row-Level Security", desc: "Queries execute under the caller's authorized organizational role and tenant boundary." },
    { title: "Gateway Observability", desc: "API Gateway middleware logs request identifiers and enforces rate limits across microservices." },
    { title: "Data Minimization", desc: "Public intake forms collect only the contact details submitted for demos, careers, or inquiries." },
    { title: "Tenant Separation", desc: "Multi-tenant organizational boundaries prevent cross-organization data visibility." },
    { title: "Account & Session Termination", desc: "Users and administrators can clear active sessions or request removal of evaluation records." },
    { title: "Governance Roadmap", desc: "Privacy and data-handling controls continue to evolve toward enterprise compliance standards." },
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
            Privacy Policy
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Authoritative data privacy principles governing the Axios Enterprise Intelligence platform.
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
        <span>Axios Technologies, Inc. · Enterprise Legal · Inquiries: </span>
        <a href="mailto:support.axiosai@gmail.com" className="text-neutral-600 hover:underline">
          support.axiosai@gmail.com
        </a>
      </div>
    </div>
  );
}
