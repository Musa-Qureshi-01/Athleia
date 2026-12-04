import {
  Activity,
  AudioLines,
  BookOpen,
  Boxes,
  Bell,
  Building2,
  Cable,
  ClipboardList,
  Compass,
  FileStack,
  FolderSearch,
  Grid2X2,
  History,
  House,
  Layers3,
  MessagesSquare,
  ScanSearch,
  Search,
  Settings2,
  ShieldCheck,
  Star,
  Waypoints,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const groups = [
  "Knowledge & discovery",
  "AI & intelligence",
  "Industrial operations",
  "Workspace management",
  "Administration",
] as const;
export type Category = (typeof groups)[number];
export type ConsoleIdentity = {
  name: string;
  workspace: string;
  scope: string;
  subject: string;
  permissions: string[];
  applications?: string[];
  evaluation: boolean;
  admin: boolean;
  local: boolean;
  allowance?: number;
};
export type Entry = {
  id: string;
  title: string;
  href: string;
  icon: LucideIcon;
  category: Category | "Console";
  description: string;
  aliases: string;
  access?: "admin";
  mode?: "preview" | "local" | "gateway" | "reference";
};

function app(
  id: string,
  title: string,
  icon: LucideIcon,
  group: number,
  description: string,
  aliases: string,
  mode: Entry["mode"] = "gateway",
  access?: Entry["access"],
): Entry {
  return {
    id,
    title,
    href: "/workspace/" + id,
    icon,
    category: groups[group],
    description,
    aliases,
    mode,
    access,
  };
}

export const applications = [
  app(
    "search",
    "Enterprise Search",
    Search,
    0,
    "Find passages and trace them to their source documents.",
    "retrieve hybrid sparse dense knowledge",
  ),
  app(
    "documents",
    "Document Intelligence",
    FileStack,
    0,
    "Browse documents, inspect passages and manage uploads.",
    "library corpus ingestion upload files",
  ),
  app(
    "knowledge",
    "Knowledge Explorer",
    Waypoints,
    0,
    "Inspect knowledge packages, source records and relationships.",
    "ontology graph OKF lifecycle",
  ),
  app(
    "assistant",
    "Axios Assistant",
    MessagesSquare,
    1,
    "Work through questions with a contextual, cited conversation.",
    "ask copilot chat",
  ),
  app(
    "intelligence",
    "Intelligence",
    ScanSearch,
    1,
    "Run a grounded inquiry and inspect the supporting evidence.",
    "reason confidence citations",
  ),
  app(
    "voice",
    "Voice",
    AudioLines,
    1,
    "Ask workspace questions by voice and inspect the cited sources.",
    "speech audio transcript",
    "local",
  ),
  app(
    "maintenance",
    "Maintenance",
    Wrench,
    2,
    "Review equipment findings, evidence and recommended work.",
    "asset risk equipment analysis",
  ),
  app(
    "compliance",
    "Safety & Compliance",
    ShieldCheck,
    2,
    "Inspect policy findings, rules and supporting evidence.",
    "scan audit regulatory",
  ),
  app(
    "investigations",
    "Investigations",
    FolderSearch,
    2,
    "Explore investigation records and their operational context.",
    "cases incidents",
    "preview",
  ),
  app(
    "telemetry",
    "Telemetry",
    Activity,
    2,
    "Inspect asset signals and recorded operating conditions.",
    "sensors plant readings",
  ),
  app(
    "integrations",
    "Integrations",
    Cable,
    3,
    "Browse available data sources and their configuration details.",
    "connections connectors MCP sources",
    "reference",
  ),
  app(
    "issues",
    "Issues & Requests",
    ClipboardList,
    3,
    "Track workspace issues, ownership, evidence and decisions.",
    "tickets queue",
    "local",
  ),
  app(
    "settings",
    "Settings",
    Settings2,
    3,
    "Manage console preferences and review your account context.",
    "account appearance profile",
    "local",
  ),
  app(
    "admin",
    "Organization & Access",
    Building2,
    4,
    "Manage users and permissions in the authorized workspace.",
    "users roles governance",
    "gateway",
    "admin",
  ),
  app(
    "catalog",
    "Service Directory",
    Layers3,
    4,
    "Inspect the technical reference for platform services.",
    "infrastructure architecture",
    "reference",
    "admin",
  ),
];
export const consolePages: Entry[] = [
  ["home", "Console Home", House, ""],
  ["apps", "All Applications", Grid2X2, "/apps"],
  ["overview", "Organization Overview", Boxes, "/overview"],
  ["recent", "Recent Activity", History, "/recent"],
  ["notifications", "Notification Center", Bell, "/notifications"],
  ["favorites", "Favorites", Star, "/favorites"],
].map(([id, title, icon, path]) => ({
  id: String(id),
  title: String(title),
  icon: icon as LucideIcon,
  href: "/workspace" + path,
  category: "Console",
  description: "",
  aliases: "",
}));

export const registry = [...consolePages, ...applications];
export const entryById = Object.fromEntries(
  registry.map((item) => [item.id, item]),
) as Record<string, Entry>;
export const categoryIcons = [BookOpen, Compass, Boxes, Settings2, ShieldCheck];
function hasEntitlement(entry: Entry, identity: ConsoleIdentity) {
  const apps = identity.applications;
  const entitlement =
    {
      knowledge: "documents",
      voice: "assistant",
      intelligence: "assistant",
      issues: "console",
      investigations: "telemetry",
      catalog: "console",
    }[entry.id] ?? entry.id;
  return apps?.includes(entitlement);
}
export const permitted = (entry: Entry, identity: ConsoleIdentity) =>
  identity.local || ((!entry.access || (identity.admin && !identity.evaluation)) &&
  (identity.evaluation || !["maintenance", "compliance", "telemetry"].includes(entry.id) || identity.permissions.includes("operations.read")) &&
  (identity.evaluation || !identity.applications || entry.category === "Console" || ["settings","favorites","recent","admin","integrations"].includes(entry.id) ||
    hasEntitlement(entry, identity)));
export const scopedGateway = process.env.NEXT_PUBLIC_SCOPED_GATEWAY !== "false";
export function availability(entry: Entry, identity: ConsoleIdentity) {
  if (entry.mode === "reference") return "Reference";
  if (identity.evaluation && !identity.local && entry.mode !== "local" && entry.category !== "Console" && !["settings","favorites","recent","integrations"].includes(entry.id)) {
    return "Evaluation preview";
  }
  if (!identity.local && ["voice", "issues"].includes(entry.id)) return hasEntitlement(entry, identity) ? "Available" : "Requires live service";
  if (entry.mode === "local") return "On this device";
  if (identity.local) return "Evaluation preview";
  if (entry.mode === "preview") return "Unavailable";
  return hasEntitlement(entry, identity) ? "Available" : "Requires live service";
}
