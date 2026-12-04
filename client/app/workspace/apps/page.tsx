"use client";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { availability, groups } from "@/lib/console-registry";
import { PageTitle, AppRow, State } from "@/components/workspace/ConsoleUI";
function Catalog() {
  const { identity, available } = useConsole();
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const group = params.get("group") || "All";
  const apps = available.filter((e) => e.category !== "Console");
  function filterGroup(name: string) {
    const url = new URL(location.href);
    if (name === "All") url.searchParams.delete("group");
    else url.searchParams.set("group", name);
    window.history.pushState(null, "", url);
  }
  const filtered = apps.filter(
    (e) =>
      (group === "All" || e.category === group) &&
      [e.title, e.aliases, e.description, e.category]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <div className="ax-page">
      <PageTitle description="Find and launch the tools available in your workspace." />
      <div className="ax-catalog-layout">
        <nav className="ax-filter-nav" aria-label="Application categories">
          <h2>Categories</h2>
          {[
            "All",
            ...groups.filter((g) => apps.some((e) => e.category === g)),
          ].map((g) => (
            <button
              aria-pressed={g === group}
              key={g}
              onClick={() => filterGroup(g)}
            >
              {g}
              <small>
                {apps.filter((e) => g === "All" || e.category === g).length}
              </small>
            </button>
          ))}
        </nav>
        <div>
          <label className="ax-field">
            <Search size={16} />
            <input
              aria-label="Filter applications"
              placeholder="Filter applications by name or capability"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          {groups.map((g) => {
            const items = filtered.filter((e) => e.category === g);
            return (
              items.length > 0 && (
                <section key={g}>
                  <h2 className="ax-subhead">{g}</h2>
                  <div className="ax-list">
                    {items.map((e) => (
                      <AppRow
                        key={e.id}
                        entry={e}
                        meta={e.description + " · " + availability(e, identity)}
                        pinnable
                      />
                    ))}
                  </div>
                </section>
              )
            );
          })}
          {!filtered.length && (
            <State title="No matching applications">
              Try another category or search term.
            </State>
          )}
        </div>
      </div>
    </div>
  );
}
export default function Apps() {
  return (
    <Suspense>
      <Catalog />
    </Suspense>
  );
}
