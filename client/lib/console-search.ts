import {
  entryById,
  scopedGateway,
  type Entry,
  type ConsoleIdentity,
} from "./console-registry";
import {
  FileSearch,
  ListFilter,
  MessageSquarePlus,
  Upload,
} from "lucide-react";
import type { RetrievalResultItem } from "./api";

export type Hit = { entry: Entry; group: string };
export function searchActions(identity: ConsoleIdentity): Entry[] {
  const actions: Entry[] = [
    {
      ...entryById.apps,
      id: "browse",
      title: "Browse applications",
      icon: ListFilter,
    },
    {
      ...entryById.search,
      id: "find",
      title: "Search knowledge",
      icon: FileSearch,
    },
    {
      ...entryById.assistant,
      id: "ask",
      title: "Ask Axios",
      icon: MessageSquarePlus,
    },
  ];
  if (
    identity.evaluation ||
    (scopedGateway && identity.permissions.includes("documents.upload"))
  )
    actions.push({
      ...entryById.documents,
      id: "upload",
      title: identity.evaluation ? "Add a preview file" : "Upload documents",
      icon: Upload,
      href: entryById.documents.href + "?action=upload",
    });
  return actions;
}
type SearchProvider = { group: string; entries: Entry[] };
export function rankProviders(
  query: string,
  providers: SearchProvider[],
): Hit[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return providers
    .flatMap(({ group, entries }) =>
      entries.map((entry) => {
        const name = entry.title.toLowerCase(),
          extra = [entry.aliases, entry.description, entry.category]
            .join(" ")
            .toLowerCase();
        const scores = terms.map((t) =>
          name === t
            ? 12
            : name.startsWith(t)
              ? 7
              : name.includes(t)
                ? 4
                : extra.includes(t)
                  ? 1
                  : 0,
        );
        return {
          entry,
          group,
          score: scores.every(Boolean)
            ? scores.reduce<number>((a, b) => a + b, 0)
            : -1,
        };
      }),
    )
    .filter((r) => r.score >= 0)
    .sort((a, b) => b.score - a.score);
}
export function localProviders(
  entries: Entry[],
  identity: ConsoleIdentity,
  docs: Entry[],
): SearchProvider[] {
  return [
    {
      group: "Applications",
      entries: entries.filter(
        (e) => e.category !== "Console" && e.id !== "settings",
      ),
    },
    {
      group: "Console",
      entries: entries.filter((e) => e.category === "Console"),
    },
    { group: "Settings", entries: entries.filter((e) => e.id === "settings") },
    { group: "Actions", entries: searchActions(identity) },
    {
      group: identity.evaluation ? "Evaluation documents" : "Session documents",
      entries: docs,
    },
  ];
}
export function passageHit(query: string, item: Pick<RetrievalResultItem,"chunk_id"|"document_name"|"section_path"|"page_number">): Hit {
  return {
    group: "Passages",
    entry: {
      ...entryById.search,
      id: "passage:" + item.chunk_id,
      title: item.document_name,
      href:
        entryById.search.href +
        "?q=" +
        encodeURIComponent(query) +
        "&passage=" +
        encodeURIComponent(item.chunk_id),
      description: [item.section_path, "p. " + item.page_number]
        .filter(Boolean)
        .join(" · "),
    },
  };
}
