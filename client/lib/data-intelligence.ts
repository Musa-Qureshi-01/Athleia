import { consoleRequest } from "./api";
import type { ConsoleIdentity } from "./console-registry";

export const metadataRoot = "/workspace/data-intelligence";
export const metadataSections = [
  ["overview", "Overview"],
  ["catalog", "Data Catalog"],
  ["lineage", "Data Lineage"],
  ["quality", "Data Quality"],
  ["glossary", "Business Glossary"],
  ["governance", "Data Governance"],
] as const;
export type MetadataSection = (typeof metadataSections)[number][0];
export function metadataHref(section: MetadataSection) {
  return section === "overview" ? metadataRoot : metadataRoot + "/" + section;
}
export function metadataAccess(identity: ConsoleIdentity) {
  return !identity.evaluation && !identity.local &&
    identity.applications?.includes("data-intelligence") === true &&
    identity.permissions.includes("workspace.read");
}
export function metadataPreview(identity: ConsoleIdentity) {
  return identity.evaluation;
}
export function metadataVisible(identity: ConsoleIdentity) {
  return metadataAccess(identity) || metadataPreview(identity);
}

export const kinds = {
  database: "Databases", databaseSchema: "Schemas", table: "Tables",
  pipeline: "Pipelines", dashboard: "Dashboards", glossaryTerm: "Glossary terms",
  classification: "Classifications", policy: "Policies",
} as const;
export type Kind = keyof typeof kinds;
export type Citation = { title: string; href: string; version?: number; updatedAt?: number };
type Named = { id?: string; name?: string; displayName?: string; tagFQN?: string; fullyQualifiedName?: string };
export type MetadataRecord = Named & {
  id: string; kind: Kind; description?: string; citation: Citation; updatedAt?: number; entityStatus?: string;
  owners: Named[]; tags: Named[]; relatedTerms: Named[]; charts: Named[]; tasks: Named[];
  synonyms?: string[];
  columns: { name: string; dataTypeDisplay?: string; dataType?: string; description?: string; constraint?: string }[];
  rules: { name: string; effect?: string; description?: string }[];
  assets?: { id: string; asset_key: string; site_key: string }[];
};
export type MetadataList = { items: MetadataRecord[]; nextOffset: number | null };
export type MetadataLineage = {
  nodes: MetadataRecord[];
  edges: { fromEntity: string; toEntity: string; direction: string; columns: { fromColumns: string[]; toColumn: string }[] }[];
  truncated: boolean;
};
export type MetadataQuality = {
  profile: { timestamp?: number; rowCount?: number; columnCount?: number };
  tests: { id: string; name: string; description?: string; testCaseStatus?: string; latest: { timestamp?: number; testCaseStatus?: string } }[];
};
export type MetadataConnection = { registered: boolean; credentialStored: boolean; runtimeConfigured: boolean };

export function metadataCall<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal) {
  return consoleRequest<T>("data-intelligence/" + path, {
    method, signal, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
