import { groups } from "./library";
import { DocsShell } from "./navigation";
import "./docs.css";

export default function Layout({ children }: { children: React.ReactNode }) {
  const index = groups.map(({ name, pages }) => ({
    name,
    pages: pages.map(({ title, href, source }) => ({
      title, href, body: source.replace(/\]\([^)]+\)/g, "").replace(/[#*|`[\]]/g, "").replace(/\s+/g, " "),
    })),
  }));
  return <DocsShell groups={index}>{children}</DocsShell>;
}
