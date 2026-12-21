import { DocsShell } from "../docs/navigation";
import { groups } from "./library";
import "../docs/docs.css";
import "./reference.css";

export default function Layout({ children }: { children: React.ReactNode }) {
  const index = groups.map(({ name, pages }) => ({
    name, pages: pages.map((page) => ({
      href: page.href, title: page.title, body: page.body,
      ...("method" in page ? { method: page.method, path: page.path } : {}),
    })),
  }));
  return <DocsShell groups={index} api>{children}</DocsShell>;
}
