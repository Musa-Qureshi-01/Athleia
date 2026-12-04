"use client";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Boxes,
  Compass,
  Search,
  Star,
  History,
} from "lucide-react";
import { useConsole } from "@/components/workspace/ConsoleContext";
import {
  AppRow,
  resources,
  SectionTitle,
} from "@/components/workspace/ConsoleUI";
import { groups } from "@/lib/console-registry";
import { searchActions } from "@/lib/console-search";

const areas = [
  {
    name: "Knowledge & discovery",
    desc: "Documents, passages and knowledge packages.",
    Icon: BookOpen,
  },
  {
    name: "AI & intelligence",
    desc: "Contextual conversations and cited reasoning.",
    Icon: Compass,
  },
  {
    name: "Industrial operations",
    desc: "Equipment, safety and investigation records.",
    Icon: Boxes,
  },
];
function Contours() {
  return (
    <svg
      className="ax-contours"
      viewBox="0 0 410 180"
      aria-hidden="true"
      fill="none"
    >
      {Array.from({ length: 24 }, (_, i) => {
        const points = Array.from({ length: 85 }, (_, n) => {
          const a = (n * Math.PI) / 42;
          const r = 1 + i * 0.064;
          const wobble =
            1 + 0.12 * Math.cos(3 * a + 0.5) + 0.08 * Math.sin(5 * a);
          return [
            (262 + 82 * r * wobble * Math.cos(a) + 19 * Math.sin(a)).toFixed(1),
            (
              112 +
              35 * r * wobble * Math.sin(a) -
              0.36 * 82 * r * Math.cos(a)
            ).toFixed(1),
          ].join(",");
        });
        return (
          <polygon
            key={i}
            points={points.join(" ")}
            stroke="currentColor"
            strokeWidth=".8"
          />
        );
      })}
    </svg>
  );
}
export default function ConsoleHome() {
  const { identity, available, prefs, setSurface } = useConsole();
  const entries = [...available, ...resources(identity)];
  const pinned = prefs.favorites
    .flatMap((id) => entries.filter((e) => e.id === id))
    .slice(0, 3);
  const recent = prefs.recent
    .flatMap((v) => entries.filter((e) => e.id === v.id))
    .slice(0, 3);
  return (
    <div className="ax-page ax-home">
      <header className="ax-page-title">
        <div>
          <h1>Console Home</h1>
          <p>
            Your starting point for organizational knowledge and operations.
          </p>
        </div>
      </header>
      <section className="ax-discovery">
        <Contours />
        <div>
          <span className="ax-hero-label">
            <Compass size={14} /> Workspace discovery
          </span>
          <h2>What are you looking for?</h2>
          <button onClick={() => setSurface("search")}>
            <Search size={19} />
            <span>Search applications, resources and actions</span>
            <kbd>Ctrl K</kbd>
          </button>
        </div>
      </section>
      <div className="ax-quick">
        {searchActions(identity)
          .filter((e) => e.id !== "browse")
          .map((e) => (
            <Link key={e.id} href={e.href}>
              <e.icon size={15} />
              {e.title}
              <ArrowUpRight size={13} />
            </Link>
          ))}
      </div>
      <SectionTitle
        title="Explore applications"
        href="/workspace/apps"
        label="All applications"
      />
      <div className="ax-areas">
        {areas.map(({ name, desc, Icon }, i) => (
          <Link
            key={name}
            href={"/workspace/apps?group=" + encodeURIComponent(groups[i])}
          >
            <span className={"ax-area-icon tone-" + i}>
              <Icon size={21} />
            </span>
            <h3>{name}</h3>
            <p>{desc}</p>
            <ArrowUpRight className="ax-area-arrow" size={15} />
          </Link>
        ))}
      </div>
      <div className="ax-columns">
        {[
          {
            title: "Recently accessed",
            items: recent,
            Icon: History,
            href: "/workspace/recent",
            empty: "Applications and documents you open will appear here.",
          },
          {
            title: "Favorites",
            items: pinned,
            Icon: Star,
            href: "/workspace/favorites",
            empty: "Pin an application or document to keep it close.",
          },
        ].map((s) => (
          <section key={s.title}>
            <SectionTitle title={s.title} href={s.href} />
            <div className="ax-list">
              {s.items.length ? (
                s.items.map((e) => <AppRow key={e.id} entry={e} />)
              ) : (
                <div className="ax-empty">
                  <s.Icon size={20} />
                  <p>{s.empty}</p>
                </div>
              )}
            </div>
          </section>
        ))}
      </div>
      <div className="ax-guide">
        <BookOpen size={18} />
        <div>
          <strong>
            {identity.evaluation
              ? "Getting started in Evaluation"
              : "Getting started"}
          </strong>
          <p>
            {identity.evaluation
              ? "Start with a sample document, then follow a passage back to its source."
              : "Browse the application catalog and pin the tools you use most."}
          </p>
        </div>
        <button
          aria-label="Read console guide"
          onClick={() => setSurface("help")}
        >
          <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
