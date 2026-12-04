"use client";
import Link from "next/link";
import { useRef } from "react";
import { Ellipsis } from "lucide-react";
import {
  ArrowUpRight,
  ChevronRight,
  CircleHelp,
  FileText,
  Star,
} from "lucide-react";
import {
  entryById,
  type Entry,
  type ConsoleIdentity,
} from "@/lib/console-registry";
import { getCorpusDocuments } from "@/lib/corpus-store";
import { useConsole } from "./ConsoleContext";

export function resources(identity: ConsoleIdentity): Entry[] {
  return getCorpusDocuments(identity).map((d) => ({
    ...entryById.documents,
    id: "doc:" + d.id,
    title: d.name,
    href: entryById.documents.href + "?doc=" + encodeURIComponent(d.id),
    icon: FileText,
    description: d.type,
    aliases: "document resource",
  }));
}
export function PageTitle({
  title,
  description,
  children,
}: {
  title?: string;
  description?: string;
  children?: React.ReactNode;
}) {
  const { active } = useConsole();
  return (
    <header className="ax-page-title">
      <div>
        <h1>{title ?? active.title}</h1>
        <p>{description ?? active.description}</p>
      </div>
      {children}
    </header>
  );
}
export function State({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="ax-state" role="status">
      <CircleHelp size={18} />
      <div>
        <strong>{title}</strong>
        {children && <p>{children}</p>}
      </div>
    </div>
  );
}
export function Pin({ id, title }: { id: string; title: string }) {
  const { prefs, pin } = useConsole();
  const on = prefs.favorites.includes(id);
  return (
    <button
      className="ax-icon"
      type="button"
      aria-label={(on ? "Unpin " : "Pin ") + title}
      aria-pressed={on}
      onClick={() => pin(id)}
    >
      <Star size={16} fill={on ? "currentColor" : "none"} />
    </button>
  );
}
export function AppRow({
  entry,
  meta,
  pinnable = false,
}: {
  entry: Entry;
  meta?: string;
  pinnable?: boolean;
}) {
  return (
    <div className="ax-row">
      <Link href={entry.href}>
        <span className="ax-symbol">
          <entry.icon size={17} />
        </span>
        <span>
          <strong>{entry.title}</strong>
          <small>{meta ?? entry.description}</small>
        </span>
      </Link>
      {pinnable ? (
        <Pin id={entry.id} title={entry.title} />
      ) : (
        <ChevronRight size={14} />
      )}
    </div>
  );
}
export function SectionTitle({
  title,
  href,
  label,
}: {
  title: string;
  href?: string;
  label?: string;
}) {
  return (
    <div className="ax-section-title">
      <h2>{title}</h2>
      {href && (
        <Link href={href}>
          {label || "View all"} <ArrowUpRight size={14} />
        </Link>
      )}
    </div>
  );
}

export function RecordActions({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <details
      className="ax-record-actions"
      ref={menu}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget))
          e.currentTarget.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && menu.current) {
          menu.current.open = false;
          menu.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary className="ax-icon" aria-label={label}>
        <Ellipsis size={18} />
      </summary>
      <div
        onClick={() => {
          if (menu.current) menu.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
