"use client";
import {useEffect,useState} from "react";
import {PageTitle} from "@/components/workspace/ConsoleUI";
import {useConsole} from "@/components/workspace/ConsoleContext";
import {consoleRequest,message} from "@/lib/api";
import {
  DEFAULT_COMPANY_PROFILE,
  readCompanyProfile,
  readImageAsDataUrl,
  saveCompanyProfile,
  type CompanyProfile,
} from "@/lib/profiles";

type Policy = {name:string;active:boolean;preferences:Record<string,unknown>;query_limit:number;search_enabled:boolean};
type Member = {principal_id:string;role:string;active:boolean};
type Audit = {id:string;operation:string;target:string;outcome:string;created_at:string};

export default function Administration() {
  const { identity } = useConsole();
  if (identity.local || identity.evaluation) return (
    <div className="ax-page">
      <PageTitle description="Preview the controls available to organization administrators." />
      <section className="ax-panel">
        <h2>Example member roles</h2>
        <div className="ax-setting"><span>Organization owner</span><span>Owner</span></div>
        <div className="ax-setting"><span>Workspace administrator</span><span>Admin</span></div>
        <div className="ax-setting"><span>Engineering team member</span><span>Member</span></div>
        <div className="ax-setting"><span>External reviewer</span><span>Viewer</span></div>
      </section>
      <section className="ax-panel">
        <h2>Organization controls</h2>
        <p>Invitations, member access, workspace policy and audit records require an organization administrator.</p>
      </section>
    </div>
  );
  if (!identity.admin) return (
    <div className="ax-page">
      <PageTitle title="Access restricted" description="Organization administration requires an administrator role." />
    </div>
  );
  return <LiveAdministration />;
}

function LiveAdministration() {
  const {identity} = useConsole();
  const [policy,setPolicy] = useState<Policy|null>(null);
  const [members,setMembers] = useState<Member[]>([]);
  const [audit,setAudit] = useState<Audit[]>([]);
  const [email,setEmail] = useState("");
  const [role,setRole] = useState("member");
  const [invite,setInvite] = useState("");
  const [error,setError] = useState("");
  const [companySaved, setCompanySaved] = useState("");
  const [company, setCompany] = useState<CompanyProfile>(() => readCompanyProfile(identity.workspace));
  const [revision,refresh] = useState(0);
  const ownRole = members.find(m=>m.principal_id===identity.subject)?.role;
  const roles = ownRole==="owner" ? ["admin","member","viewer"] : ["member","viewer"];
  useEffect(()=>{
    const abort = new AbortController();
    Promise.all([
      consoleRequest<Member[]>("organizations/members",{signal:abort.signal}),
      consoleRequest<Audit[]>("organizations/audit",{signal:abort.signal}),
      consoleRequest<Policy>("organizations/settings",{signal:abort.signal}),
    ]).then(([m,a,p])=>{
      setMembers(m);setAudit(a);setPolicy(p);
      const saved = (p.preferences?.companyProfile ?? {}) as Partial<CompanyProfile>;
      const merged: CompanyProfile = {
        ...DEFAULT_COMPANY_PROFILE,
        ...readCompanyProfile(p.name || identity.workspace),
        ...saved,
        companyName: p.name || saved.companyName || identity.workspace,
      };
      setCompany(merged);
      saveCompanyProfile(p.name || identity.workspace, merged);
    }).catch(e=>{if(!abort.signal.aborted)setError(message(e));});
    return ()=>abort.abort();
  },[revision]);
  async function update(m: Member, role: string, active: boolean) {
    try {await consoleRequest("organizations/members/"+m.principal_id,{method:"PATCH",body:JSON.stringify({role,active})});refresh(v=>v+1);}
    catch(e){setError(message(e));}
  }
  return <main className="ax-page"><PageTitle/>
    {error && <p role="alert">{error}</p>}
    <section className="ax-panel"><h2>Members</h2>
    {members.map(m=><div className="ax-setting" key={m.principal_id}>
      <span>{m.principal_id===identity.subject ? identity.name : m.principal_id}</span>
      {m.role==="owner" || m.principal_id===identity.subject || (m.role==="admin" && ownRole!=="owner") ?
       <span>{m.role}</span> : <>
        <select aria-label="Member role" value={m.role} onChange={e=>update(m,e.target.value,m.active)}>{roles.map(r=><option key={r}>{r}</option>)}</select>
        <button className="ax-btn" onClick={()=>update(m,m.role,!m.active)}>{m.active?"Revoke":"Reactivate"}</button>
       </>}
    </div>)}</section>
    <form className="ax-panel" onSubmit={async e=>{
      e.preventDefault();setInvite("");
      try {const r=await consoleRequest<{invitation_token:string}>("organizations/invitations",{method:"POST",body:JSON.stringify({email,role})});setInvite(new URL("/login/organization#"+new URLSearchParams({invite:r.invitation_token}),location.origin).href);refresh(v=>v+1);}
      catch(err){setError(message(err));}
    }}><h2>Invite a member</h2><label>Work email <input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
    <select aria-label="Invitation role" value={role} onChange={e=>setRole(e.target.value)}>{roles.map(r=><option key={r}>{r}</option>)}</select>
    <button className="ax-btn">Create invitation</button>{invite&&<p>Share this sign-in link privately with the recipient <code className="break-all">{invite}</code></p>}</form>
    {policy && <form className="ax-panel" onSubmit={async e=>{
      e.preventDefault();
      try {await consoleRequest("organizations/settings",{method:"PUT",body:JSON.stringify(policy)});refresh(v=>v+1);}
      catch(err){setError(message(err));}
    }}><h2>Organization policy</h2>
    <label>Workspace name <input required value={policy.name} onChange={e=>setPolicy({...policy,name:e.target.value})}/></label>
    <label>Queries per allowance window <input required type="number" min={0} max={10000000} value={policy.query_limit} onChange={e=>setPolicy({...policy,query_limit:Number(e.target.value)})}/></label>
    <label><input type="checkbox" checked={policy.search_enabled} onChange={e=>setPolicy({...policy,search_enabled:e.target.checked})}/>Enable workspace search</label>
    <button className="ax-btn">Save policy</button></form>}
    {policy && (
      <form
        className="ax-panel"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setCompanySaved("");
          const nextPolicy: Policy = {
            ...policy,
            name: company.companyName || policy.name,
            preferences: {
              ...(policy.preferences || {}),
              companyProfile: company,
            },
          };
          try {
            await consoleRequest("organizations/settings", {
              method: "PUT",
              body: JSON.stringify(nextPolicy),
            });
            saveCompanyProfile(nextPolicy.name, company);
            setPolicy(nextPolicy);
            setCompanySaved("Company profile & branding saved.");
            refresh((v) => v + 1);
          } catch (err) {
            setError(message(err));
          }
        }}
      >
        <h2>Company Profile &amp; Branding</h2>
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
                    setError("");
                  } catch (err) {
                    setError(message(err));
                  }
                }}
              />
            </label>
            <span className="ax-caption">PNG, JPG, SVG, or WebP up to 250 KB</span>
          </div>
        </div>
        <label>
          Or paste logo image URL
          <input
            type="url"
            placeholder="https://..."
            value={company.logoUrl.startsWith("data:") ? "" : company.logoUrl}
            onChange={(e) => setCompany({ ...company, logoUrl: e.target.value })}
          />
        </label>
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
          Company description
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
            Founder / Admin contact email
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
        <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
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
        {companySaved && <p role="status">{companySaved}</p>}
      </form>
    )}
    <section className="ax-panel"><h2>Administrative audit</h2>{audit.map(a=><p key={a.id}>{new Date(a.created_at).toLocaleString()} · {a.operation} · {a.outcome}</p>)}</section>
  </main>;
}
