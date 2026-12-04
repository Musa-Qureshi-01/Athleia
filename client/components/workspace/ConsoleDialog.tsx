"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setEvaluationQuery } from "@/lib/evaluation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { useConsole } from "./ConsoleContext";
import { ConsoleLinks } from "./Sidebar";
import { resources } from "./ConsoleUI";
import { entryById, groups, scopedGateway } from "@/lib/console-registry";
import { clearAuthSession } from "@/lib/auth";
import {
  consoleRequest,
  gatewayNotice,
  message,
  passages,
} from "@/lib/console-api";
import {
  localProviders,
  passageHit,
  rankProviders,
  searchActions,
  type Hit,
} from "@/lib/console-search";

function Highlight({ text, q }: { text: string; q: string }) {
  const index = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  return index < 0 ? (
    <>{text}</>
  ) : (
    <>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + q.length)}</mark>
      {text.slice(index + q.length)}
    </>
  );
}
function Discovery() {
  const { identity, available, prefs, setSurface } = useConsole();
  const [input, setInput] = useState("");
  const q = input.trim();
  const [selected, setSelected] = useState(0);
  const [response, setResponse] = useState<{
    query: string;
    hits: Hit[];
    notice: string;
  } | null>(null);
  const router = useRouter();
  const docs = resources(identity);
  const entries = [...available, ...docs];
  const providers = localProviders(available, identity, docs);
  const local = q
    ? rankProviders(q, providers).slice(0, 12)
    : [
        ...prefs.favorites
          .flatMap((id) =>
            entries
              .filter((e) => e.id === id)
              .map((entry) => ({ entry, group: "Favorites" })),
          )
          .slice(0, 3),
        ...prefs.recent
          .filter((r) => !prefs.favorites.includes(r.id))
          .flatMap((r) =>
            entries
              .filter((e) => e.id === r.id)
              .map((entry) => ({ entry, group: "Recent" })),
          )
          .slice(0, 3),
        ...searchActions(identity).map((entry) => ({
          entry,
          group: "Actions",
        })),
      ];
  useEffect(() => {
    if (
      q.length < 2 ||
      q.length > 200 ||
      (!identity.local &&
        (!scopedGateway ||
          !identity.permissions.includes("query.run") ||
          !identity.applications?.includes("search")))
    )
      return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const items = identity.local
          ? await passages(identity, q, controller.signal)
          : (
              await consoleRequest<{
                results: Parameters<typeof passageHit>[1][];
              }>("retrieve/suggest", {
                method: "POST",
                body: JSON.stringify({ query: q }),
                signal: controller.signal,
              })
            ).results;
        if (!controller.signal.aborted)
          setResponse({
            query: q,
            hits: items.slice(0, 4).map((i) => passageHit(q, i)),
            notice: "",
          });
      } catch (error) {
        if (!controller.signal.aborted)
          setResponse({ query: q, hits: [], notice: message(error) });
      }
    }, 240);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, identity]);
  const raw = [...local, ...(response?.query === q ? response.hits : [])];
  if (q)
    raw.push(
      {
        group: "Continue with",
        entry: {
          ...entryById.search,
          id: "results",
          title: "View all results",
          href: entryById.search.href + "?q=" + encodeURIComponent(q),
          description: q,
        },
      },
      {
        group: "Continue with",
        entry: {
          ...entryById.assistant,
          id: "ask-query",
          title: "Ask Axios about this query",
          href: entryById.assistant.href + "?q=" + encodeURIComponent(q),
          description: "Open a draft question",
        },
      },
    );
  const sections = Array.from(new Set(raw.map((x) => x.group)));
  const hits = sections.flatMap((g) => raw.filter((h) => h.group === g));
  const index = Math.min(selected, hits.length - 1);
  useEffect(() => {
    document
      .getElementById("ax-hit-" + index)
      ?.scrollIntoView({ block: "nearest" });
  }, [index]);
  function choose(hit: Hit) {
    setSurface(null);
    if (identity.local && q) {
      const destination = new URL(hit.entry.href, location.origin);
      if (destination.searchParams.has("q")) {
        const target = destination.pathname === entryById.assistant.href ? "assistant" : "search";
        setEvaluationQuery(target, q);
        destination.searchParams.delete("q");
        router.push(destination.pathname + destination.search);
        return;
      }
    }
    router.push(hit.entry.href);
  }
  return (
    <>
      <div className="ax-discovery-input">
        <Search size={21} />
        <input
          autoFocus
          role="combobox"
          aria-label="Search the console"
          aria-expanded="true"
          aria-controls="ax-results"
          aria-autocomplete="list"
          aria-activedescendant={index >= 0 ? "ax-hit-" + index : undefined}
          placeholder="Search applications, resources and actions"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setSelected(0);
            setResponse(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setSelected(
                (index + (e.key === "ArrowDown" ? 1 : -1) + hits.length) %
                  Math.max(1, hits.length),
              );
            }
            if (e.key === "Enter" && hits[index]) {
              e.preventDefault();
              choose(hits[index]);
            }
          }}
        />
      </div>
      <div
        id="ax-results"
        role="listbox"
        aria-label="Discovery results"
        className="ax-results"
      >
        {sections.map((group) => (
          <div key={group} role="group" aria-label={group}>
            <h3>{group}</h3>
            {hits
              .filter((h) => h.group === group)
              .map((hit) => {
                const i = hits.indexOf(hit);
                return (
                  <button
                    key={hit.entry.id}
                    role="option"
                    type="button"
                    tabIndex={-1}
                    id={"ax-hit-" + i}
                    aria-selected={i === index}
                    onClick={() => choose(hit)}
                  >
                    <hit.entry.icon size={16} />
                    <span>
                      <strong>
                        <Highlight text={hit.entry.title} q={q} />
                      </strong>
                      <small>
                        {hit.entry.description || hit.entry.category}
                      </small>
                    </span>
                    <ArrowRight size={14} />
                  </button>
                );
              })}
          </div>
        ))}
      </div>
      <div className="ax-dialog-note">
        {(response?.query === q && response.notice) ||
          (identity.evaluation
            ? "Resource results use your personal library."
            : !scopedGateway
              ? gatewayNotice
              : "Use ↑ and ↓ to select a result.")}
      </div>
    </>
  );
}
export function ConsoleDialog() {
  const { identity, available, surface, setSurface } = useConsole();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!surface) return;
    const el = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    el?.showModal();
    el?.querySelector<HTMLInputElement>("input")?.focus();
    return () => {
      el?.close();
      if (previous?.isConnected) previous.focus();
    };
  }, [surface]);
  if (!surface) return null;
  const titles = {
    search: "Universal search",
    launcher: "Application launcher",
    help: "Console guide",
    account: "Your account",
    navigation: "Navigation",
  };
  return (
    <dialog
      ref={ref}
      className={"ax-dialog ax-dialog-" + surface}
      aria-labelledby="ax-dialog-title"
      onCancel={() => setSurface(null)}
      onClick={(e) => {
        if (e.target === ref.current) {
          const b = ref.current.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            setSurface(null);
        }
      }}
    >
      <header>
        <h2 id="ax-dialog-title">{titles[surface]}</h2>
        <button
          className="ax-icon"
          aria-label="Close dialog"
          onClick={() => setSurface(null)}
        >
          <X size={18} />
        </button>
      </header>
      {surface === "search" && (
        <Discovery
          key={
            identity.subject + ":" + identity.scope + ":" + identity.workspace
          }
        />
      )}
      {surface === "launcher" && (
        <>
          <div className="ax-launcher-groups">
            {groups.map((g) => {
              const items = available.filter((e) => e.category === g);
              return (
                items.length > 0 && (
                  <section key={g}>
                    <h3>{g}</h3>
                    {items.map((e) => (
                      <Link
                        href={e.href}
                        onClick={() => setSurface(null)}
                        key={e.id}
                      >
                        <e.icon size={16} />
                        {e.title}
                      </Link>
                    ))}
                  </section>
                )
              );
            })}
          </div>
          <Link
            className="ax-dialog-foot"
            href={entryById.apps.href}
            onClick={() => setSurface(null)}
          >
            Browse all applications <ArrowRight size={15} />
          </Link>
        </>
      )}
      {surface === "help" && (
        <div className="ax-dialog-body">
          <h3>Find your way around</h3>
          <p>
            Open Applications to switch tools. Use Ctrl+K or ⌘K to find a
            destination, then use the arrow keys and Enter to open it.
          </p>
          <h3>Your workspace</h3>
          <p>
            {identity.local
              ? "Explore sample documents, try a passage search, and pin applications. Your evaluation activity clears when you end the session."
              : "The catalog shows destinations available in your current account context."}
          </p>
          <Link href="/workspace/apps" onClick={() => setSurface(null)}>
            Explore applications →
          </Link>
        </div>
      )}
      {surface === "account" && (
        <div className="ax-dialog-body">
          <h3>{identity.name}</h3>
          <p>{identity.workspace}</p>
          <Link href="/workspace/settings" onClick={() => setSurface(null)}>
            Account settings
          </Link>
          <hr />
          <button
            className="ax-btn"
            onClick={() => {
              clearAuthSession();
              location.replace(identity.evaluation ? "/login" : "/login/organization");
            }}
          >
            {identity.local ? "End evaluation" : "Sign out"}
          </button>
        </div>
      )}
      {surface === "navigation" && <ConsoleLinks />}
    </dialog>
  );
}
