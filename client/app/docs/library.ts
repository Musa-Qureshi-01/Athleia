import { readFileSync } from "node:fs";
import { join } from "node:path";
import { marked } from "marked";
import navigation from "@/content/navigation.json";

export const groups = navigation.map(({ name, slugs }) => ({
  name,
  pages: slugs.map((slug) => {
    const source = readFileSync(join(process.cwd(), "content/docs", slug + ".md"), "utf8").replaceAll("\r\n", "\n");
    const [heading, description] = source.split("\n\n");
    const href = slug === "index" ? "/docs" : "/docs/" + slug;
    return { href, title: heading.slice(2), description, source, group: name };
  }),
}));

export const pages = groups.flatMap((group) => group.pages);

export function article(source: string) {
  const blocks = marked.lexer(source).slice(1);
  const headings = blocks.flatMap((t) => t.type === "heading"
    ? [{ text: t.text as string, id: anchor(t.text) }]
    : []);
  return { blocks, headings };
}

export function anchor(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
