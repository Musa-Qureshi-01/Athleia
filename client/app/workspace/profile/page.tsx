"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Globe, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { consoleRequest, message } from "@/lib/api";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { PageTitle } from "@/components/workspace/ConsoleUI";
import { Metadata } from "@/components/workspace/RecordBrowser";
import {
  evaluationProfileName,
  evaluationWorkspaceLabel,
  setEvaluationProfileName,
} from "@/lib/evaluation";
import {
  readCompanyProfile,
  readImageAsDataUrl,
  readUserProfile,
  saveCompanyProfile,
  saveUserProfile,
  type CompanyProfile,
  type UserProfile,
} from "@/lib/profiles";

export default function ProfilePage() {
  const { identity } = useConsole();
  const [profileName, setProfileName] = useState(() => evaluationProfileName());
  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    readUserProfile(identity.scope, evaluationProfileName() || identity.name),
  );
  const [company, setCompany] = useState<CompanyProfile>(() => readCompanyProfile(identity.workspace));
  const [companyPolicy, setCompanyPolicy] = useState<{
    name: string;
    active: boolean;
    preferences: Record<string, unknown>;
    query_limit: number;
    search_enabled: boolean;
  } | null>(null);
  const [editingCompany, setEditingCompany] = useState(false);
  const [companyStatus, setCompanyStatus] = useState("");
  const [profileStatus, setProfileStatus] = useState("");
  const [contactOpen, setContactOpen] = useState(false);
  const [contactSubject, setContactSubject] = useState("");
  const [contactQuery, setContactQuery] = useState("");
  const [contactSent, setContactSent] = useState("");

  useEffect(() => {
    if (identity.evaluation || identity.local) return;
    const c = new AbortController();
    consoleRequest<{
      name: string;
      active: boolean;
      preferences: Record<string, unknown>;
      query_limit: number;
      search_enabled: boolean;
    }>(
      "organizations/settings",
      { signal: c.signal },
    )
      .then((res) => {
        setCompanyPolicy(res);
        const saved = (res.preferences?.companyProfile ?? {}) as Partial<CompanyProfile>;
        const merged: CompanyProfile = {
          ...readCompanyProfile(res.name || identity.workspace),
          ...saved,
          companyName: res.name || saved.companyName || identity.workspace,
        };
        setCompany(merged);
        saveCompanyProfile(res.name || identity.workspace, merged);
      })
      .catch(() => {});
    return () => c.abort();
  }, [identity.evaluation, identity.local, identity.workspace]);

  return (
    <div className="ax-page">
      <PageTitle
        title={identity.evaluation ? "Evaluation Profile & Contact" : "Profile & Contact"}
        description="Manage your personal profile details and view company contact information."
      />
      <div className="ax-split">
        <section className="ax-panel" id="profile">
          <h2>{identity.evaluation ? "Evaluation Profile" : "My Profile"}</h2>
          <Metadata
            fields={[
              ["Account", identity.name],
              ["Workspace", evaluationWorkspaceLabel(identity)],
              [
                "Session",
                identity.local
                  ? "Evaluation (Local)"
                  : identity.evaluation
                    ? "Evaluation"
                    : identity.admin
                      ? "Organizational (Admin)"
                      : "Organizational (Member)",
              ],
            ]}
          />
          {identity.evaluation ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setEvaluationProfileName(profileName);
                saveUserProfile(identity.scope, { ...userProfile, fullName: profileName });
                setProfileStatus("Profile name updated.");
              }}
              style={{ marginTop: "1rem" }}
            >
              <label>
                Your name
                <input
                  value={profileName}
                  maxLength={80}
                  placeholder="Enter your name"
                  onChange={(e) => setProfileName(e.target.value)}
                />
              </label>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <button className="ax-btn primary">Save profile name</button>
              </div>
              {profileStatus && <p role="status">{profileStatus}</p>}
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveUserProfile(identity.scope, userProfile);
                setProfileStatus("Your profile was saved.");
              }}
              style={{ marginTop: "1rem" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div className="ax-avatar">
                  {userProfile.avatarUrl ? (
                    <img src={userProfile.avatarUrl} alt={userProfile.fullName || identity.name} />
                  ) : (
                    (userProfile.fullName || identity.name).slice(0, 2).toUpperCase()
                  )}
                </div>
                <div style={{ display: "grid", gap: "4px" }}>
                  <label className="ax-upload-btn">
                    Upload photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await readImageAsDataUrl(file);
                          setUserProfile({ ...userProfile, avatarUrl: dataUrl });
                        } catch (err) {
                          setProfileStatus(message(err));
                        }
                      }}
                    />
                  </label>
                  <span className="ax-caption">PNG, JPG, or WebP up to 250 KB</span>
                </div>
              </div>
              <label>
                Full name
                <input
                  maxLength={80}
                  placeholder="Your display name"
                  value={userProfile.fullName}
                  onChange={(e) => setUserProfile({ ...userProfile, fullName: e.target.value })}
                />
              </label>
              <div className="ax-form-grid">
                <label>
                  Job title
                  <input
                    maxLength={80}
                    placeholder="e.g. Reliability Lead"
                    value={userProfile.jobTitle}
                    onChange={(e) => setUserProfile({ ...userProfile, jobTitle: e.target.value })}
                  />
                </label>
                <label>
                  Department
                  <input
                    maxLength={80}
                    placeholder="e.g. Operations Engineering"
                    value={userProfile.department}
                    onChange={(e) => setUserProfile({ ...userProfile, department: e.target.value })}
                  />
                </label>
              </div>
              <label>
                Direct phone
                <input
                  maxLength={40}
                  placeholder="+1 (800) 555-0199"
                  value={userProfile.phone}
                  onChange={(e) => setUserProfile({ ...userProfile, phone: e.target.value })}
                />
              </label>
              <label>
                Bio
                <textarea
                  rows={2}
                  maxLength={300}
                  placeholder="Short role summary..."
                  value={userProfile.bio}
                  onChange={(e) => setUserProfile({ ...userProfile, bio: e.target.value })}
                />
              </label>
              <button className="ax-btn primary">Save my profile</button>
              {profileStatus && <p role="status">{profileStatus}</p>}
            </form>
          )}
        </section>

        <section className="ax-panel" id="contact">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <h2 style={{ margin: 0 }}>Company &amp; Contact</h2>
            <span className="ax-badge">Verified Org</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", margin: "1rem 0 0.75rem" }}>
            <div className="ax-logo-box">
              {company.logoUrl ? (
                <img src={company.logoUrl} alt={company.companyName} />
              ) : (
                (company.companyName || "A").slice(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <strong style={{ fontSize: 15, display: "block" }}>{company.companyName}</strong>
              {company.industry && (
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>{company.industry}</div>
              )}
            </div>
          </div>
          {company.description && (
            <p style={{ marginBottom: "1rem", color: "var(--text-secondary)", fontSize: 13 }}>
              {company.description}
            </p>
          )}
          <div style={{ display: "grid", gap: "8px" }}>
            <a
              href={`mailto:${company.supportEmail}`}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid var(--border-subtle)",
                background: "var(--bg-primary)",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-secondary)" }}>
                <Mail size={15} /> Support email
              </span>
              <strong style={{ fontSize: 13 }}>{company.supportEmail}</strong>
            </a>
            <a
              href={`mailto:${company.founderEmail}`}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid var(--border-subtle)",
                background: "var(--bg-primary)",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-secondary)" }}>
                <ShieldCheck size={15} /> Founder / Admin
              </span>
              <strong style={{ fontSize: 13 }}>{company.founderEmail}</strong>
            </a>
            {company.contactPhone && (
              <a
                href={`tel:${company.contactPhone}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-primary)",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-secondary)" }}>
                  <Phone size={15} /> Contact phone
                </span>
                <strong style={{ fontSize: 13 }}>{company.contactPhone}</strong>
              </a>
            )}
            {company.website && (
              <a
                href={company.website}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-primary)",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-secondary)" }}>
                  <Globe size={15} /> Website
                </span>
                <strong style={{ fontSize: 13 }}>{company.website}</strong>
              </a>
            )}
            {company.headquarters && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-primary)",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-secondary)" }}>
                  <MapPin size={15} /> Headquarters
                </span>
                <strong style={{ fontSize: 13 }}>{company.headquarters}</strong>
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "1rem" }}>
            <button
              type="button"
              className="ax-btn primary"
              onClick={() => {
                setContactOpen((open) => !open);
                setContactSent("");
              }}
            >
              {contactOpen ? "Hide contact form" : "Contact support / Query"}
            </button>
            {identity.admin && (
              <button
                type="button"
                className="ax-btn"
                onClick={() => {
                  setEditingCompany((v) => !v);
                  setCompanyStatus("");
                }}
              >
                {editingCompany ? "Close company editor" : "Edit company profile"}
              </button>
            )}
          </div>
          {identity.admin && editingCompany && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCompanyStatus("");
                try {
                  if (companyPolicy) {
                    const nextPolicy = {
                      ...companyPolicy,
                      name: company.companyName || companyPolicy.name,
                      preferences: {
                        ...(companyPolicy.preferences || {}),
                        companyProfile: company,
                      },
                    };
                    await consoleRequest("organizations/settings", {
                      method: "PUT",
                      body: JSON.stringify(nextPolicy),
                    });
                    setCompanyPolicy(nextPolicy);
                  }
                  saveCompanyProfile(company.companyName || identity.workspace, company);
                  setCompanyStatus("Company profile & logo saved.");
                  setEditingCompany(false);
                } catch (err) {
                  setCompanyStatus(message(err));
                }
              }}
              style={{ marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid var(--border-subtle)" }}
            >
              <h3>Edit Company Profile</h3>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div className="ax-logo-box">
                  {company.logoUrl ? (
                    <img src={company.logoUrl} alt="Company logo" />
                  ) : (
                    (company.companyName || "A").slice(0, 2).toUpperCase()
                  )}
                </div>
                <div style={{ display: "grid", gap: "4px" }}>
                  <label className="ax-upload-btn">
                    Upload company logo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await readImageAsDataUrl(file);
                          setCompany({ ...company, logoUrl: dataUrl });
                        } catch (err) {
                          setCompanyStatus(message(err));
                        }
                      }}
                    />
                  </label>
                  <span className="ax-caption">PNG, JPG, SVG, or WebP up to 250 KB</span>
                </div>
              </div>
              <div className="ax-form-grid">
                <label>
                  Company name
                  <input
                    required
                    value={company.companyName}
                    onChange={(e) => setCompany({ ...company, companyName: e.target.value })}
                  />
                </label>
                <label>
                  Industry
                  <input
                    value={company.industry}
                    onChange={(e) => setCompany({ ...company, industry: e.target.value })}
                  />
                </label>
                <label>
                  Website
                  <input
                    value={company.website}
                    onChange={(e) => setCompany({ ...company, website: e.target.value })}
                  />
                </label>
                <label>
                  Headquarters
                  <input
                    placeholder="e.g. Bengaluru, India"
                    value={company.headquarters}
                    onChange={(e) => setCompany({ ...company, headquarters: e.target.value })}
                  />
                </label>
              </div>
              <label>
                Description
                <textarea
                  rows={2}
                  value={company.description}
                  onChange={(e) => setCompany({ ...company, description: e.target.value })}
                />
              </label>
              <div className="ax-form-grid">
                <label>
                  Support email
                  <input
                    type="email"
                    required
                    value={company.supportEmail}
                    onChange={(e) => setCompany({ ...company, supportEmail: e.target.value })}
                  />
                </label>
                <label>
                  Founder / Admin email
                  <input
                    type="email"
                    required
                    value={company.founderEmail}
                    onChange={(e) => setCompany({ ...company, founderEmail: e.target.value })}
                  />
                </label>
              </div>
              <label>
                Contact phone
                <input
                  value={company.contactPhone}
                  onChange={(e) => setCompany({ ...company, contactPhone: e.target.value })}
                />
              </label>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <button className="ax-btn primary">Save company profile</button>
                {company.logoUrl && (
                  <button
                    type="button"
                    className="ax-btn"
                    onClick={() => setCompany({ ...company, logoUrl: "" })}
                  >
                    Remove logo
                  </button>
                )}
              </div>
            </form>
          )}
          {companyStatus && <p role="status" style={{ marginTop: "0.5rem" }}>{companyStatus}</p>}
          {contactOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setContactSent("Query recorded in UI preview (not connected to backend yet).");
                setContactSubject("");
                setContactQuery("");
              }}
              style={{ marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid var(--border-subtle)" }}
            >
              <h3>Send a Query</h3>
              <label>
                Subject
                <input
                  required
                  maxLength={120}
                  placeholder="Question about Axios Enterprise or demo"
                  value={contactSubject}
                  onChange={(e) => setContactSubject(e.target.value)}
                />
              </label>
              <label>
                Query
                <textarea
                  rows={3}
                  required
                  maxLength={1000}
                  placeholder="Write your query here..."
                  value={contactQuery}
                  onChange={(e) => setContactQuery(e.target.value)}
                />
              </label>
              <button className="ax-btn primary">Submit query (UI preview)</button>
              {contactSent && <p role="status">{contactSent}</p>}
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
