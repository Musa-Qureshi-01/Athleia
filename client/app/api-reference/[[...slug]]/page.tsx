import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, ArrowRight, ArrowLeft, Download } from "lucide-react";
import { article } from "../../docs/library";
import { Block } from "../../docs/blocks";
import { Contents } from "../../docs/navigation";
import { pages, groups, type Endpoint } from "../library";
import { Builder } from "../builder";
import { Fields, Parameters } from "../fields";

type Props = { params: Promise<{ slug?: string[] }> };
export const dynamicParams = false;
export function generateStaticParams() {
  return pages.map(({ href }) => ({ slug: href.split("/").slice(2) }));
}
async function findPage({ params }: Props) {
  const { slug = [] } = await params;
  return pages.find((page) => page.href === ["/api-reference", ...slug].join("/")) ?? notFound();
}

export async function generateMetadata(props: Props) {
  const { title, description } = await findPage(props);
  return { title: title + " | AxiosAI API Reference", description };
}

function Contract({ op }: { op: Endpoint }) {
  const [success, ...errors] = op.responses;
  return <>
    <p className="doc-prose">{op.description}</p>
    <div className="api-route"><span className="api-method" data-method={op.method}>{op.method}</span>{op.path}</div>
    <a className="api-jump" href="#examples">View and edit examples ↓</a>
    <h2 id="access">Access</h2>
    <p className="doc-prose">Use a <Link href="/api-reference/authentication">desktop console session</Link> with
      the <code>{op["x-application"]}</code> application enabled. Required permissions {op["x-permissions"].map((p) =>
        <code key={p}>{p}</code>)}.</p>
    <p className="doc-prose">Send <code>Authorization: Bearer $AXIOS_SESSION</code> or use the browser session cookie.
      {op.method !== "GET" && " Cookie writes require an allowed Origin."}</p>
    {["path", "query", "header"].map((location, i) => {
      const items = op.parameters.filter((p) => p.in === location);
      return items.length > 0 && <section key={location}><h2 id={location}>{["Path parameters", "Query parameters", "Request headers"][i]}</h2>
        <Parameters items={items} /></section>;
    })}
    {op.request && <section><h2 id="request">Request body</h2>
      <Fields schema={op.request.schema} label={op.mime + " · required"} /></section>}
    <h2 id="response">{success.status} {success.description}</h2>
    {success.media ? <Fields schema={success.media.schema} label="application/json" /> : <p>Empty response.</p>}
    <h2 id="errors">Errors</h2>
    <p className="doc-prose">See <Link href="/api-reference/errors">error bodies and retry guidance</Link>.</p>
    <dl className="api-errors">{errors.map(({ status, description }) => <div key={status}><dt>{status}</dt><dd>{description}</dd></div>)}</dl>
  </>;
}

export default async function Page(props: Props) {
  const page = await findPage(props);
  const index = pages.indexOf(page);
  const op = "method" in page ? page : undefined;
  const { blocks, headings } = article(op ? "" : page.body);
  const home = page.href === "/api-reference";
  return <>
    <main id="docs-main" tabIndex={-1}>
      <nav className="doc-crumbs" aria-label="Breadcrumb"><Link href="/api-reference">API Reference</Link>
        <ChevronRight size={13} />{page.group}</nav>
      <article>
        <h1>{page.title}</h1>
        {op ? <Contract op={op} /> : blocks.map((token, i) => <Block key={i} token={token} />)}
        {home && <>
          <a className="api-download" href="/api-reference/openapi.json" download><Download size={16} />Download OpenAPI 3.1</a>
          <div className="api-index">{groups.slice(1, -1).map(({ name, pages }) => <section key={name}>
            <h2>{name}</h2>
            {pages.map((p) => "method" in p && <Link key={p.href} href={p.href}>
              <span className="api-method" data-method={p.method}>{p.method}</span>
              <span>{p.title}<small>{p.path}</small></span><ChevronRight size={14} />
            </Link>)}
          </section>)}</div>
        </>}
      </article>
      <nav className="doc-pages" aria-label="Adjacent pages">
        {[pages[index - 1], pages[index + 1]].map((p, i) => p && <Link key={p.href} href={p.href} rel={i ? "next" : "prev"}>
          <small>{i ? "Next" : "Previous"}</small>
          <span>{!i && <ArrowLeft size={15} />}{p.title}{!!i && <ArrowRight size={15} />}</span></Link>)}
      </nav>
    </main>
    {op ? <Builder key={op.href} path={op.path} parameters={op.parameters} method={op.method} mime={op.mime}
      initial={op.mime === "application/octet-stream" ? String(op.request.example) : JSON.stringify(op.request?.example, null, 2)}
      responses={op.responses.map(({ status, media }) => ({ status, value: JSON.stringify(media?.example, null, 2) }))} />
      : <Contents headings={headings} />}
  </>;
}
