"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname } from "next/navigation";
import { evaluationKey } from "@/lib/evaluation";
import {
  entryById,
  registry,
  permitted,
  type ConsoleIdentity,
} from "@/lib/console-registry";

type HistoryItem = { id: string; at: number };
type Prefs = {
  favorites: string[];
  recent: HistoryItem[];
  compact: boolean;
  dark: boolean;
  previewSources: string[];
};
const initial: Prefs = {
  favorites: [],
  recent: [],
  compact: false,
  dark: false,
  previewSources: [],
};
const fallback = new Map<string, string>();
function read(key: string, local: boolean) {
  try {
    if (local) return sessionStorage.getItem(key) ?? "";
    return localStorage.getItem(key) ?? fallback.get(key) ?? "";
  } catch {
    return fallback.get(key) ?? "";
  }
}
function decode(raw: string): Prefs {
  try {
    const p = JSON.parse(raw);
    return {
      favorites: Array.isArray(p.favorites)
        ? p.favorites.filter((x: unknown) => typeof x === "string")
        : [],
      recent: Array.isArray(p.recent)
        ? p.recent.filter(
            (x: HistoryItem) =>
              x && typeof x.id === "string" && Number.isFinite(x.at),
          )
        : [],
      previewSources: Array.isArray(p.previewSources)
        ? p.previewSources.filter((x: unknown) => typeof x === "string")
        : [],
      compact: p.compact === true,
      dark: p.dark === true,
    };
  } catch {
    return initial;
  }
}
function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener("console-preferences", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("console-preferences", fn);
  };
}
function useConsoleValue(identity: ConsoleIdentity) {
  const key = identity.local ? evaluationKey("preferences") : "axios.console.v1." + identity.scope;
  const prefs = decode(
    useSyncExternalStore(
      subscribe,
      () => read(key, identity.local),
      () => "",
    ),
  );
  const [surface, setSurface] = useState<
    "search" | "launcher" | "help" | "account" | "navigation" | null
  >(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const toggleSidebar = useCallback(() => setSidebarOpen((open) => !open), []);
  const update = useCallback(
    (apply: (p: Prefs) => Prefs) => {
      const raw = JSON.stringify(apply(decode(read(key, identity.local))));
      if (!identity.local) fallback.set(key, raw);
      try {
        (identity.local ? sessionStorage : localStorage).setItem(key, raw);
      } catch {}
      window.dispatchEvent(new Event("console-preferences"));
    },
    [key, identity.local],
  );
  const visit = useCallback(
    (id: string) =>
      update((p) => ({
        ...p,
        recent: [
          { id, at: Date.now() },
          ...p.recent.filter((item) => item.id !== id),
        ].slice(0, 40),
      })),
    [update],
  );
  const path = usePathname();
  useEffect(() => {
    const entry = registry.find((e) => e.href === path);
    if (entry && entry.category !== "Console" && permitted(entry, identity))
      visit(entry.id);
  }, [identity, path, visit]);
  const pin = (id: string) =>
    update((p) => ({
      ...p,
      favorites: p.favorites.includes(id)
        ? p.favorites.filter((x) => x !== id)
        : [...p.favorites, id],
    }));
  const available = registry.filter((item) => permitted(item, identity));
  return {
    identity,
    prefs,
    available,
    surface,
    setSurface,
    sidebarOpen,
    toggleSidebar,
    visit,
    pin,
    update,
    active: available.find((e) => e.href === path) ?? entryById.home,
  };
}
const ConsoleContext = createContext<ReturnType<typeof useConsoleValue> | null>(
  null,
);
export function ConsoleProvider({
  identity,
  children,
}: {
  identity: ConsoleIdentity;
  children: React.ReactNode;
}) {
  const value = useConsoleValue(identity);
  return (
    <ConsoleContext.Provider value={value}>{children}</ConsoleContext.Provider>
  );
}
export function useConsole() {
  const value = useContext(ConsoleContext);
  if (!value) throw Error("Console context required");
  return value;
}
