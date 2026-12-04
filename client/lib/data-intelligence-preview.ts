import type {
  Kind,
  MetadataLineage,
  MetadataList,
  MetadataQuality,
  MetadataRecord,
} from "./data-intelligence";

const now = Date.UTC(2026, 11, 4, 10, 0, 0);

const ref = (title: string, section: string, kind: Kind, id: string) => ({
  title,
  href: `/workspace/data-intelligence/${section}?kind=${kind}&asset=${id}`,
  version: 2.4,
  updatedAt: now,
});

export const PREVIEW_RECORDS: MetadataRecord[] = [
  {
    id: "preview-table-turbine-telemetry",
    name: "turbine_vibration_hourly",
    displayName: "Turbine Vibration Hourly",
    fullyQualifiedName: "prod_warehouse.telemetry.plant_a.turbine_vibration_hourly",
    kind: "table",
    description:
      "Hourly aggregated bearing vibration, rotor speed, and thermal telemetry ingested from Plant A PLC historians for predictive maintenance.",
    citation: ref("turbine_vibration_hourly", "catalog", "table", "preview-table-turbine-telemetry"),
    updatedAt: now - 1800_000,
    entityStatus: "Approved",
    owners: [{ name: "reliability-eng", displayName: "Reliability Engineering" }],
    tags: [{ tagFQN: "Tier.Tier1" }, { tagFQN: "Domain.IndustrialTelemetry" }],
    relatedTerms: [{ name: "Rotor Bearing RMS", displayName: "Rotor Bearing RMS" }],
    charts: [],
    tasks: [],
    columns: [
      { name: "asset_id", dataTypeDisplay: "UUID", description: "Canonical plant equipment identifier" },
      { name: "bucket_utc", dataTypeDisplay: "TIMESTAMP", description: "Hourly aggregation window start (UTC)" },
      { name: "bearing_rms_mm_s", dataTypeDisplay: "DOUBLE", description: "ISO 10816-3 RMS vibration velocity (mm/s)" },
      { name: "stator_temp_c", dataTypeDisplay: "DOUBLE", description: "Stator winding peak temperature (°C)" },
      { name: "anomaly_flag", dataTypeDisplay: "BOOLEAN", description: "True when vibration exceeds 4.5 mm/s threshold" },
    ],
    rules: [],
    assets: [{ id: "ast-tb-04", asset_key: "GT-04-PLANT-A", site_key: "plant-a" }],
  },
  {
    id: "preview-table-safety-incidents",
    name: "safety_permit_audits",
    displayName: "Safety Permit Audits",
    fullyQualifiedName: "prod_warehouse.compliance.ehs.safety_permit_audits",
    kind: "table",
    description:
      "Verified Lockout/Tagout (LOTO) and confined-space work permit audit records synchronized from EHS systems.",
    citation: ref("safety_permit_audits", "catalog", "table", "preview-table-safety-incidents"),
    updatedAt: now - 3600_000,
    entityStatus: "Approved",
    owners: [{ name: "ehs-governance", displayName: "EHS Governance" }],
    tags: [{ tagFQN: "PII.Restricted" }, { tagFQN: "Compliance.ISO45001" }],
    relatedTerms: [{ name: "LOTO Compliance Rate", displayName: "LOTO Compliance Rate" }],
    charts: [],
    tasks: [],
    columns: [
      { name: "permit_id", dataTypeDisplay: "VARCHAR(64)", description: "Unique EHS work permit reference" },
      { name: "site_code", dataTypeDisplay: "VARCHAR(16)", description: "Plant site identifier" },
      { name: "loto_verified", dataTypeDisplay: "BOOLEAN", description: "Dual-signature isolation verification" },
      { name: "audited_at", dataTypeDisplay: "TIMESTAMP", description: "Audit completion timestamp" },
    ],
    rules: [],
  },
  {
    id: "preview-db-prod-warehouse",
    name: "telemetry",
    displayName: "Telemetry Warehouse",
    fullyQualifiedName: "prod_warehouse.telemetry",
    kind: "database",
    description: "Primary PostgreSQL analytical database backing plant telemetry, maintenance KPIs, and compliance reporting.",
    citation: ref("Telemetry Warehouse", "catalog", "database", "preview-db-prod-warehouse"),
    updatedAt: now - 7200_000,
    entityStatus: "Approved",
    owners: [{ name: "data-platform", displayName: "Data Platform Team" }],
    tags: [{ tagFQN: "Environment.Production" }],
    relatedTerms: [],
    charts: [],
    tasks: [],
    columns: [],
    rules: [],
  },
  {
    id: "preview-schema-plant-a",
    name: "plant_a",
    displayName: "Plant A Schema",
    fullyQualifiedName: "prod_warehouse.telemetry.plant_a",
    kind: "databaseSchema",
    description: "Curated hourly and shift-level equipment telemetry tables for Plant A.",
    citation: ref("Plant A Schema", "catalog", "databaseSchema", "preview-schema-plant-a"),
    updatedAt: now - 5400_000,
    entityStatus: "Approved",
    owners: [{ name: "reliability-eng", displayName: "Reliability Engineering" }],
    tags: [{ tagFQN: "Site.PlantA" }],
    relatedTerms: [],
    charts: [],
    tasks: [],
    columns: [],
    rules: [],
  },
  {
    id: "preview-pipeline-plc-etl",
    name: "plc_historian_hourly_rollup",
    displayName: "PLC Historian Hourly Rollup",
    fullyQualifiedName: "airflow_prod.plc_historian_hourly_rollup",
    kind: "pipeline",
    description: "Scheduled hourly pipeline aggregating raw 1Hz historian streams into validated turbine vibration metrics.",
    citation: ref("PLC Historian Hourly Rollup", "lineage", "pipeline", "preview-pipeline-plc-etl"),
    updatedAt: now - 1200_000,
    entityStatus: "Approved",
    owners: [{ name: "data-platform", displayName: "Data Platform Team" }],
    tags: [{ tagFQN: "SLA.Hourly" }],
    relatedTerms: [],
    charts: [],
    tasks: [
      { name: "extract_historian_raw", displayName: "Extract Historian Raw" },
      { name: "compute_iso10816_rms", displayName: "Compute ISO 10816 RMS" },
      { name: "publish_hourly_table", displayName: "Publish Hourly Table" },
    ],
    columns: [],
    rules: [],
  },
  {
    id: "preview-dashboard-plant-health",
    name: "plant_a_reliability_exec",
    displayName: "Plant A Reliability & Anomaly Dashboard",
    fullyQualifiedName: "superset_prod.plant_a_reliability_exec",
    kind: "dashboard",
    description: "Executive reliability view tracking fleet vibration alerts, MTBF, and scheduled maintenance windows.",
    citation: ref("Plant A Reliability Dashboard", "lineage", "dashboard", "preview-dashboard-plant-health"),
    updatedAt: now - 900_000,
    entityStatus: "Approved",
    owners: [{ name: "operations-leadership", displayName: "Operations Leadership" }],
    tags: [{ tagFQN: "Tier.Tier1" }],
    relatedTerms: [],
    charts: [
      { name: "bearing_rms_trend", displayName: "Bearing RMS Trend (7d)" },
      { name: "active_anomaly_assets", displayName: "Assets Above 4.5 mm/s" },
    ],
    tasks: [],
    columns: [],
    rules: [],
  },
  {
    id: "preview-glossary-rms",
    name: "rotor_bearing_rms",
    displayName: "Rotor Bearing RMS",
    fullyQualifiedName: "IndustrialGlossary.rotor_bearing_rms",
    kind: "glossaryTerm",
    description:
      "Root-mean-square vibration velocity (mm/s) measured across turbine drive-end and non-drive-end bearings per ISO 10816-3.",
    citation: ref("Rotor Bearing RMS", "glossary", "glossaryTerm", "preview-glossary-rms"),
    updatedAt: now - 86400_000,
    entityStatus: "Approved",
    owners: [{ name: "reliability-eng", displayName: "Reliability Engineering" }],
    tags: [{ tagFQN: "Standard.ISO10816" }],
    relatedTerms: [{ name: "mean_time_between_failures", displayName: "Mean Time Between Failures" }],
    synonyms: ["Vibration Velocity RMS", "ISO 10816 RMS"],
    charts: [],
    tasks: [],
    columns: [],
    rules: [],
  },
  {
    id: "preview-class-pii",
    name: "PII",
    displayName: "PII Classification",
    fullyQualifiedName: "PII",
    kind: "classification",
    description: "Sensitive operator, badge, or personal safety audit attributes requiring masked display outside authorized roles.",
    citation: ref("PII Classification", "governance", "classification", "preview-class-pii"),
    updatedAt: now - 172800_000,
    entityStatus: "Approved",
    owners: [{ name: "security-governance", displayName: "Security Governance" }],
    tags: [],
    relatedTerms: [],
    charts: [],
    tasks: [],
    columns: [],
    rules: [],
  },
  {
    id: "preview-policy-telemetry-access",
    name: "TelemetryReadOnlyPolicy",
    displayName: "Telemetry Read-Only Governance Policy",
    fullyQualifiedName: "TelemetryReadOnlyPolicy",
    kind: "policy",
    description: "Restricts raw PII columns on EHS tables while allowing engineering teams read access to aggregated telemetry.",
    citation: ref("Telemetry Read-Only Policy", "governance", "policy", "preview-policy-telemetry-access"),
    updatedAt: now - 259200_000,
    entityStatus: "Approved",
    owners: [{ name: "security-governance", displayName: "Security Governance" }],
    tags: [],
    relatedTerms: [],
    charts: [],
    tasks: [],
    columns: [],
    rules: [
      { name: "AllowCatalogRead", effect: "allow", description: "Allow viewing approved metadata, lineage, and quality profiles." },
      { name: "DenyEvaluationWrite", effect: "deny", description: "Block credential registration and mutations in Evaluation workspaces." },
    ],
  },
];

export function previewDirectorySearch(kind: Kind, query: string): MetadataList {
  const q = query.trim().toLowerCase();
  const items = PREVIEW_RECORDS.filter(
    (item) =>
      item.kind === kind &&
      (!q ||
        item.name?.toLowerCase().includes(q) ||
        item.displayName?.toLowerCase().includes(q) ||
        item.fullyQualifiedName?.toLowerCase().includes(q)),
  );
  return { items, nextOffset: null };
}

export function previewRecord(id: string): MetadataRecord | null {
  return PREVIEW_RECORDS.find((item) => item.id === id) ?? null;
}

export function previewLineageFor(record: MetadataRecord): MetadataLineage {
  const table = PREVIEW_RECORDS[0];
  const pipeline = PREVIEW_RECORDS[4];
  const dashboard = PREVIEW_RECORDS[5];
  return {
    nodes: [pipeline, table, dashboard, record].filter(
      (item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx,
    ),
    edges: [
      {
        fromEntity: pipeline.id,
        toEntity: table.id,
        direction: "upstreamEdges",
        columns: [{ fromColumns: ["raw_vibration_hz", "asset_tag"], toColumn: "bearing_rms_mm_s" }],
      },
      {
        fromEntity: table.id,
        toEntity: dashboard.id,
        direction: "downstreamEdges",
        columns: [{ fromColumns: ["bearing_rms_mm_s", "anomaly_flag"], toColumn: "active_anomaly_assets" }],
      },
    ],
    truncated: false,
  };
}

export function previewQualityFor(record: MetadataRecord): MetadataQuality {
  return {
    profile: {
      timestamp: now - 1800_000,
      rowCount: record.id === "preview-table-safety-incidents" ? 18420 : 148920,
      columnCount: record.columns.length || 5,
    },
    tests: [
      {
        id: "qt-1",
        name: "bearing_rms_non_negative",
        description: "Ensure bearing_rms_mm_s >= 0 across all hourly partitions",
        testCaseStatus: "Success",
        latest: { timestamp: now - 1800_000, testCaseStatus: "Success" },
      },
      {
        id: "qt-2",
        name: "asset_id_not_null",
        description: "Verify every telemetry row maps to a canonical asset UUID",
        testCaseStatus: "Success",
        latest: { timestamp: now - 1800_000, testCaseStatus: "Success" },
      },
      {
        id: "qt-3",
        name: "stator_temp_upper_bound",
        description: "Flag rows exceeding 135 °C stator limit for maintenance triage",
        testCaseStatus: "Failed",
        latest: { timestamp: now - 1800_000, testCaseStatus: "Failed" },
      },
    ],
  };
}
