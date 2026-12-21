import Link from "next/link";
import Image from "next/image";
import { Marked, type Token } from "marked";
import hljs from "highlight.js/lib/core";
import shell from "highlight.js/lib/languages/bash";
import powershell from "highlight.js/lib/languages/powershell";
import json from "highlight.js/lib/languages/json";
import { ArrowUpRight, ArrowDown, ArrowRight, BookOpen, Boxes, Cloud, Database, FileText, Info, Link2, ListOrdered, Monitor, Rocket, Server, Terminal } from "lucide-react";
import { anchor, pages } from "./library";
import { Copy } from "./navigation";

hljs.registerLanguage("bash", shell);
hljs.registerLanguage("powershell", powershell);
hljs.registerLanguage("json", json);

const icons = { client: Monitor, service: Server, store: Database, external: Cloud, queue: ListOrdered, module: Boxes, file: FileText };

// Flow fences alternate typed nodes and labelled edges. A dashed edge is asynchronous.
function Flow({ text, branches = false }: { text: string; branches?: boolean }) {
  const [caption, ...lines] = text.split("\n");
  return (
    <figure className={branches ? "doc-flow doc-system" : "doc-flow"}>
      <ol>
        {lines.map((line, i) => {
          if (branches && i > 2 && i % 2) return null;
          if (i % 2) return (
            <li key={i} className={line.startsWith("async ") ? "edge async" : "edge"}>
              <ArrowDown size={15} aria-hidden />{line}
            </li>
          );
          const [kind, title, detail] = line.split("|");
          const Icon = icons[kind as keyof typeof icons];
          const node = (
            <div className={"node " + kind}>
              <Icon size={19} aria-hidden /><strong>{title}</strong><span>{detail}</span>
            </div>
          );
          return branches && i > 2
            ? <li className="branch" key={i}>
                <div className="edge">{lines[2].split("|")[1]} <ArrowRight size={14} aria-hidden /> {lines[i - 1]}</div>
                {node}
              </li>
            : <li key={i}>{node}</li>;
        })}
      </ol>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

function Example({ text, lang }: { text: string; lang?: string }) {
  const html = lang && hljs.getLanguage(lang) ? hljs.highlight(text, { language: lang }).value : null;
  return (
    <div className="doc-code">
      <div>{lang || "text"}<Copy value={text} /></div>
      <pre tabIndex={0}>{html ? <code dangerouslySetInnerHTML={{ __html: html }} /> : <code>{text}</code>}</pre>
    </div>
  );
}

const destinations = [Rocket, BookOpen, Boxes, Terminal];

function Related({ paths }: { paths: string }) {
  return (
    <div className="doc-related">
      {paths.split("\n").map((path, i) => {
        const [slug, label] = path.split("|");
        const p = pages.find((page) => page.href === "/docs/" + slug)!;
        const Icon = destinations[i % destinations.length];
        return <Link key={slug} href={p.href}>
          <Icon size={19} /><ArrowUpRight size={16} />
          <strong>{p.title}</strong><span>{label}</span>
        </Link>;
      })}
    </div>
  );
}

// Only tracked Markdown enters the renderer. Keep raw HTML out of articles.
const markdown = new Marked({ renderer: { html() { throw Error("HTML in documentation"); } } });

export function Block({ token }: { token: Token }) {
  switch (token.type) {
    case "space": return null;
    case "heading": {
      const id = anchor(token.text);
      return <h2 id={id}><a href={"#" + id}>{token.text}<Link2 size={17} aria-hidden /></a></h2>;
    }
    case "code":
      if (token.lang === "system") return <Flow text={token.text} branches />;
      if (token.lang === "flow") return <Flow text={token.text} />;
      if (token.lang === "related") return <Related paths={token.text} />;
      return <Example text={token.text} lang={token.lang} />;
    case "blockquote":
      return <aside className="doc-note" aria-label="Note"><Info size={18} /><div dangerouslySetInnerHTML={{ __html: markdown.parser(token.tokens ?? []) }} /></aside>;
    case "paragraph": {
      const first = token.tokens?.[0];
      if (first?.type === "image") return (
        <figure><a href={first.href}><Image width={1280} height={800} src={first.href} alt={first.text} unoptimized /></a>
          <figcaption>{first.title}</figcaption></figure>
      );
    }
  }
  return <div className="doc-prose" dangerouslySetInnerHTML={{ __html: markdown.parser([token]) }} />;
}
