"use client";
import Link from "next/link";
import { Building2, ChevronRight, CircleHelp, Database, Mail, PanelTop, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { consolePages, entryById, type Entry } from "@/lib/console-registry";
import { metadataHref, metadataRoot, metadataSections, metadataVisible } from "@/lib/data-intelligence";
import { evaluationWorkspaceLabel } from "@/lib/evaluation";
import { readCompanyProfile } from "@/lib/profiles";
import { useConsole } from "./ConsoleContext";
import { resources } from "./ConsoleUI";

export function ConsoleLinks() {
  const { identity, available, prefs, active, setSurface } = useConsole();
  const path = usePathname();
  const company = readCompanyProfile(identity.workspace);
  const inMetadata = path === metadataRoot || path.startsWith(metadataRoot + "/");
  const entries = [...available, ...resources(identity)];
  const link = (item: Entry) => (
    <Link
      key={item.id}
      href={item.href}
      onClick={() => setSurface(null)}
      aria-current={active.id === item.id ? "page" : undefined}
    >
      <item.icon size={16} />
      {item.title}
    </Link>
  );
  return (
    <>
      <div className="ax-workspace">
        <span className="ax-symbol">
          {identity.evaluation ? (
            <UserRound size={16} />
          ) : company.logoUrl ? (
            <img
              src={company.logoUrl}
              alt={company.companyName || identity.workspace}
              style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 5 }}
            />
          ) : identity.workspace.toLowerCase().includes("axios") ? (
            <img
              src="/axios-mark.png"
              alt="Axios"
              style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 5 }}
            />
          ) : (
            <Building2 size={16} />
          )}
        </span>
        <span>
          <small>{identity.evaluation ? "Evaluation Profile" : "Workspace"}</small>
          <strong>{evaluationWorkspaceLabel(identity)}</strong>
        </span>
      </div>
      <nav className="ax-links" aria-label="Console navigation">
        <h2>Workspace</h2>
        {consolePages.map(link)}
        {metadataVisible(identity) && (
          <details className="ax-metadata-nav" key={String(inMetadata)} open={inMetadata || undefined}>
            <summary><Database size={16} /> Data Intelligence <ChevronRight size={15} /></summary>
            {metadataSections.map(([section, title]) => (
              <Link key={section} href={metadataHref(section)} onClick={() => setSurface(null)}
                aria-current={path === metadataHref(section) ? "page" : undefined}>
                {title}
              </Link>
            ))}
          </details>
        )}
        <h2>Management</h2>
        {[
          entryById.integrations,
          entryById.settings,
          ...available.filter((e) => e.access),
        ].map(link)}
        {prefs.favorites.some((id) => entries.find((e) => e.id === id)) && (
          <>
            <h2>Pinned</h2>
            {prefs.favorites
              .flatMap((id) => entries.filter((e) => e.id === id))
              .slice(0, 3)
              .map(link)}
          </>
        )}
      </nav>
      <div className="ax-sidefoot">
        <Link href="/workspace/profile" onClick={() => setSurface(null)}>
          <UserRound size={16} />
          Profile &amp; Contact
          <Mail size={13} style={{ marginLeft: "auto", opacity: 0.7 }} />
        </Link>
        <button onClick={() => setSurface("help")}>
          <CircleHelp size={16} />
          Console guide
        </button>
        <span>
          <PanelTop size={14} /> Axios Console
        </span>
      </div>
    </>
  );
}
export function Sidebar() {
  return (
    <aside className="ax-side">
      <ConsoleLinks />
    </aside>
  );
}
