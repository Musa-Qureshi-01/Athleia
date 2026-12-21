import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ChevronRight, List } from "lucide-react";
import { article, pages } from "../library";
import { Contents } from "../navigation";
import { Block } from "../blocks";

type Props = { params: Promise<{ slug?: string[] }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return pages.map(({ href }) => ({ slug: href.split("/").slice(2) }));
}

async function findPage({ params }: Props) {
  const { slug = [] } = await params;
  return pages.find((page) => page.href === ["/docs", ...slug].join("/")) ?? notFound();
}

export async function generateMetadata(props: Props) {
  const { title, description } = await findPage(props);
  return { title: title + " | AxiosAI Documentation", description, openGraph: { title, description } };
}

export default async function Page(props: Props) {
  const page = await findPage(props);
  const index = pages.indexOf(page);
  const { blocks, headings } = article(page.source);
  const group = pages.find((p) => p.group === page.group)!;

  return (
    <>
      <main id="docs-main" tabIndex={-1}>
        <nav className="doc-crumbs" aria-label="Breadcrumb">
          <Link href="/docs">Docs</Link><ChevronRight size={13} />
          <Link href={group.href}>{page.group}</Link>
        </nav>
        <details className="doc-outline">
          <summary><List size={16} />On this page</summary>
          <nav aria-label="Page sections">
            {headings.map(({ id, text }) => <a key={id} href={"#" + id}>{text}</a>)}
          </nav>
        </details>
        <article>
          <h1>{page.title}</h1>
          {blocks.map((token, i) => <Block token={token} key={i} />)}
        </article>
        <nav className="doc-pages" aria-label="Adjacent pages">
          {[pages[index - 1], pages[index + 1]].map((p, i) => p && (
            <Link key={p.href} href={p.href} rel={i ? "next" : "prev"}>
              <small>{i ? "Next" : "Previous"}</small>
              <span>{!i && <ArrowLeft size={15} />}{p.title}{!!i && <ArrowRight size={15} />}</span>
            </Link>
          ))}
        </nav>
      </main>
      <Contents headings={headings} />
    </>
  );
}
