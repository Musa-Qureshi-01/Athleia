"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookOpen, Boxes, Cable, Check, ChevronDown, Copy as CopyIcon, LifeBuoy, List, Menu, Moon, Rocket, Search, Server, ShieldCheck, Sun, Terminal, X } from "lucide-react";

type Group = { name: string; pages: { title: string; href: string; body: string; method?: string; path?: string }[] };
const icons = [Rocket, BookOpen, Boxes, Server, Cable, ShieldCheck, Terminal, LifeBuoy];

export function Copy({ value }: { value: string }) {
  const [status, setStatus] = useState("Copy");
  useEffect(() => {
    if (status === "Copy") return;
    const id = setTimeout(() => setStatus("Copy"), 2400);
    return () => clearTimeout(id);
  }, [status]);
  return (
    <button aria-live="polite" onClick={async () => {
      try {
        await navigator.clipboard.writeText(value);
        setStatus("Copied");
      } catch {
        setStatus("Select text to copy");
      }
    }}>
      {status === "Copied" ? <Check size={14} /> : <CopyIcon size={14} />}{status}
    </button>
  );
}

function Sidebar({ groups, close }: { groups: Group[]; close?: () => void }) {
  const path = usePathname();
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const link = current.current;
    const tree = link?.closest<HTMLElement>(".doc-grid > .doc-tree");
    if (!link || !tree) return;
    const offset = link.getBoundingClientRect().top - tree.getBoundingClientRect().top;
    if (offset < 0 || offset > tree.clientHeight - 64) {
      tree.scrollTop += offset - tree.clientHeight / 3;
    }
  }, [path]);
  return (
    <nav aria-label="Documentation" className="doc-tree">
      {groups.map(({ name, pages }, i) => {
        const Icon = icons[i] || BookOpen;
        return (
          <details key={name} open={pages.some((p) => p.href === path)}>
            <summary><Icon size={16} />{name}<ChevronDown size={14} /></summary>
            {pages.map(({ href, title, method }) => (
              <Link key={href} ref={href === path ? current : undefined} aria-current={href === path ? "page" : undefined}
                onClick={close} href={href} prefetch={false}>{method && <span className="api-method" data-method={method}>{method}</span>}{title}</Link>
            ))}
          </details>
        );
      })}
    </nav>
  );
}

function SearchPanel({ groups, close }: { groups: Group[]; close: () => void }) {
  const [query, setQuery] = useState("");
  const router = useRouter();
  const terms = query.toLowerCase().trim().split(/\s+/);
  const hits = groups.flatMap(({ name, pages }) => pages.map((p) => {
    const title = p.title.toLowerCase();
    const body = p.body.toLowerCase();
    const score = terms.every((word) => /^(get|post|patch|put|delete)$/.test(word) && p.method
      ? p.method.toLowerCase() === word : body.includes(word) || name.toLowerCase().includes(word))
      ? 1 + terms.filter((word) => title.includes(word)).length * 2 + Number(title.startsWith(terms[0]))
      : 0;
    return { ...p, name, score };
  })).filter((p) => p.score).sort((a, b) => b.score - a.score);

  return (
    <>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (hits.length) { close(); router.push(hits[0].href); }
      }}>
        <Search size={20} />
        <input aria-label="Search documentation" placeholder="Search documentation" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" onClick={close} aria-label="Close search"><X size={20} /></button>
      </form>
      <p role="status">{query ? hits.length + " matching pages" : "Browse documentation"}</p>
      <div className="doc-hits">
        {hits.map(({ href, title, name, method, path }) => <Link key={href} href={href} prefetch={false} onClick={close}>
          <span>{title}{path && <small className="api-result">{method} {path}</small>}</span><small>{name}</small>
        </Link>)}
        {!hits.length && <p>Try a shorter term or a service name.</p>}
      </div>
    </>
  );
}

export function DocsShell({ groups, children, api = false }: { groups: Group[]; children: React.ReactNode; api?: boolean }) {
  const search = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const preferred = localStorage.getItem("axios-docs-theme");
    document.querySelector(".docs")?.setAttribute("data-theme", preferred || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        menu.current?.close();
        search.current?.showModal();
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  return (
    <div className={api ? "docs api-reference" : "docs"} data-theme="light">
      <a className="doc-skip" href="#docs-main">Skip to content</a>
      <header>
        <div className="doc-bar">
          <button className="doc-mobile" onClick={() => menu.current?.showModal()} aria-label="Open navigation"><Menu size={20} /></button>
          <Link href="/" className="doc-logo">axios</Link>
          <Link href="/docs" className="doc-label" aria-current={!api ? "location" : undefined}>Docs</Link>
          <Link href="/api-reference" className="doc-api" aria-current={api ? "location" : undefined}>API<span> Reference</span></Link>
          <button className="doc-search" onClick={() => search.current?.showModal()} aria-label="Search documentation">
            <Search size={16} /><span>{api ? "Search methods, paths and resources" : "Search documentation"}</span><kbd>Ctrl K</kbd>
          </button>
          <button className="doc-theme" aria-label="Toggle color theme" onClick={(event) => {
            const next = event.currentTarget.closest(".docs")?.getAttribute("data-theme") !== "dark";
            event.currentTarget.closest(".docs")?.setAttribute("data-theme", next ? "dark" : "light");
            localStorage.setItem("axios-docs-theme", next ? "dark" : "light");
          }}><Moon size={18} /><Sun size={18} /></button>
          <Link className="doc-login" href="/login">Sign in <ArrowUpRight size={15} /></Link>
        </div>
      </header>
      <dialog className="doc-modal" aria-label="Documentation search" ref={search}>
        <SearchPanel groups={groups} close={() => search.current?.close()} />
      </dialog>
      <dialog className="doc-drawer" aria-label="Documentation navigation" ref={menu}>
        <button aria-label="Close navigation" onClick={() => menu.current?.close()}><X size={20} /></button>
        <Sidebar groups={groups} close={() => menu.current?.close()} />
      </dialog>
      <div className="doc-grid">
        <Sidebar groups={groups} />
        {children}
      </div>
    </div>
  );
}

export function Contents({ headings }: { headings: { text: string; id: string }[] }) {
  const [active, setActive] = useState(headings[0]?.id);
  useEffect(() => {
    const items = headings.map(({ id }) => document.getElementById(id));
    const read = () => {
      const passed = items.filter((el) => el && el.getBoundingClientRect().top < 140);
      setActive(passed.at(-1)?.id || headings[0]?.id);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, [headings]);
  return (
    <nav aria-label="On this page" className="doc-toc">
      <strong><List size={15} />On this page</strong>
      {headings.map(({ id, text }) => <a key={id} aria-current={active === id ? "location" : undefined} href={"#" + id}>{text}</a>)}
    </nav>
  );
}
