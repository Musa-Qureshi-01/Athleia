"use client";

import { McpLogoDispatcher } from "@/components/visuals/McpLogos";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { EnterpriseIntegrations } from "@/components/workspace/EnterpriseIntegrations";
import { PageTitle } from "@/components/workspace/ConsoleUI";
import { RecordBrowser, Metadata } from "@/components/workspace/RecordBrowser";
interface McpIntegration {
  id: string;
  name: string;
  category: "productivity" | "ai_mcp" | "database";
  categoryLabel: string;
  tagline: string;
  description: string;
  connected: boolean;
  type: "OAuth" | "SSE" | "stdio" | "API Key";
  serverUrl?: string;
  toolsCount: number;
  sampleTools: string[];
}

function IntegrationName({ id, name }: { id: string; name: string }) {
  return (
    <span className="ax-integration-name">
      <McpLogoDispatcher id={id} />
      <span>{name}</span>
    </span>
  );
}

// All integrations start disconnected by default — no fake mock connections
const AVAILABLE_MCPS: McpIntegration[] = [
  // ── Enterprise Productivity & Workspace ──
  {
    id: "google-workspace",
    name: "Google Workspace",
    category: "productivity",
    categoryLabel: "Workspace & Tools",
    tagline: "Docs, Drive & Gmail",
    description:
      "Read, search, and ground prompts across Google Docs, Sheets, Drive files, and Gmail threads via official MCP.",
    connected: false,
    type: "OAuth",
    toolsCount: 14,
    sampleTools: ["docs_search", "drive_read_file", "gmail_get_threads"],
  },
  {
    id: "slack",
    name: "Slack MCP",
    category: "productivity",
    categoryLabel: "Workspace & Tools",
    tagline: "Channels & DMs",
    description:
      "Context ingestion from operational dispatch channels, plant shift handoffs, and incident huddles.",
    connected: false,
    type: "OAuth",
    toolsCount: 8,
    sampleTools: [
      "slack_search_messages",
      "slack_read_channel",
      "slack_post_summary",
    ],
  },
  {
    id: "jira",
    name: "Atlassian Jira",
    category: "productivity",
    categoryLabel: "Workspace & Tools",
    tagline: "Issues & Sprints",
    description:
      "Link engineering anomalies and maintenance tasks directly to Jira Service Management tickets.",
    connected: false,
    type: "API Key",
    toolsCount: 11,
    sampleTools: [
      "jira_get_issue",
      "jira_create_work_order",
      "jira_search_jql",
    ],
  },
  {
    id: "confluence",
    name: "Confluence MCP",
    category: "productivity",
    categoryLabel: "Workspace & Tools",
    tagline: "SOPs & Spaces",
    description:
      "Sync corporate engineering manuals, safety standard operating procedures, and technical specifications.",
    connected: false,
    type: "OAuth",
    toolsCount: 6,
    sampleTools: ["confluence_read_page", "confluence_search_space"],
  },
  {
    id: "github",
    name: "GitHub MCP",
    category: "productivity",
    categoryLabel: "Workspace & Tools",
    tagline: "Repos & PRs",
    description:
      "Inspect PLC logic firmware repos, automation scripts, and Docker microservice configurations.",
    connected: false,
    type: "OAuth",
    toolsCount: 16,
    sampleTools: ["github_search_code", "github_read_file", "github_list_prs"],
  },
  {
    id: "notion",
    name: "Notion MCP",
    category: "productivity",
    categoryLabel: "Workspace & Tools",
    tagline: "Wikis & Databases",
    description:
      "Retrieve project roadmaps, equipment catalogs, and procedural checklists maintained in Notion workspaces.",
    connected: false,
    type: "OAuth",
    toolsCount: 9,
    sampleTools: ["notion_query_database", "notion_get_page"],
  },
  {
    id: "meeting-notes",
    name: "Meeting Notes",
    category: "productivity",
    categoryLabel: "Workspace & Tools",
    tagline: "Granola & Fireflies",
    description:
      "Extract plant shift changeover minutes, safety committee discussions, and engineering decisions.",
    connected: false,
    type: "API Key",
    toolsCount: 4,
    sampleTools: ["notes_search_transcripts", "notes_extract_action_items"],
  },

  // ── Advanced AI & Remote MCP Servers ──
  {
    id: "glean-mcp",
    name: "Glean Remote MCP",
    category: "ai_mcp",
    categoryLabel: "AI & Knowledge",
    tagline: "Enterprise Search",
    description:
      "Official remote MCP server for deep enterprise semantic search across all corporate cloud apps.",
    connected: false,
    type: "SSE",
    toolsCount: 7,
    sampleTools: [
      "glean_search_all",
      "glean_get_document",
      "glean_entity_lookup",
    ],
  },
  {
    id: "context7",
    name: "Context7 MCP",
    category: "ai_mcp",
    categoryLabel: "AI & Knowledge",
    tagline: "Upstash Context",
    description:
      "Upstash Context7 real-time context streaming engine for token-optimized retrieval on large docs.",
    connected: false,
    type: "SSE",
    toolsCount: 5,
    sampleTools: ["context7_stream_context", "context7_retrieve_chunks"],
  },
  {
    id: "deepwiki",
    name: "DeepWiki MCP",
    category: "ai_mcp",
    categoryLabel: "AI & Knowledge",
    tagline: "Multi-Repo Wiki",
    description:
      "Deep structured architectural search across multi-repository engineering documents and RFCs.",
    connected: false,
    type: "stdio",
    toolsCount: 6,
    sampleTools: ["deepwiki_query", "deepwiki_explain_architecture"],
  },
  {
    id: "mem0",
    name: "Mem0 MCP",
    category: "ai_mcp",
    categoryLabel: "AI & Knowledge",
    tagline: "Adaptive Memory",
    description:
      "Continuous user and plant context memory layer, recalling technician preferences and past inquiries.",
    connected: false,
    type: "API Key",
    toolsCount: 5,
    sampleTools: [
      "mem0_add_memory",
      "mem0_search_memories",
      "mem0_get_profile",
    ],
  },
  {
    id: "ekos",
    name: "EKOS Compiler",
    category: "ai_mcp",
    categoryLabel: "AI & Knowledge",
    tagline: "Knowledge Graph",
    description:
      "Automated causal relationship graph compiler mapping dependencies between industrial equipment and SOPs.",
    connected: false,
    type: "SSE",
    toolsCount: 8,
    sampleTools: ["ekos_compile_ontology", "ekos_trace_causal_path"],
  },
  {
    id: "raven",
    name: "Knowledge Raven",
    category: "ai_mcp",
    categoryLabel: "AI & Knowledge",
    tagline: "Standards Crawler",
    description:
      "Autonomous agent monitoring OSHA, ISO, and ASME engineering code updates and regulatory changes.",
    connected: false,
    type: "stdio",
    toolsCount: 4,
    sampleTools: ["raven_crawl_standard", "raven_extract_clauses"],
  },

  // ── Databases & Warehouses ──
  {
    id: "company-db",
    name: "Company DB MCP",
    category: "database",
    categoryLabel: "Databases",
    tagline: "PostgreSQL / MySQL",
    description:
      "Direct read-only schema discovery, foreign key introspection, and parameterized operational queries.",
    connected: false,
    type: "stdio",
    toolsCount: 12,
    sampleTools: [
      "db_list_tables",
      "db_describe_schema",
      "db_execute_readonly",
    ],
  },
  {
    id: "snowflake",
    name: "Snowflake MCP",
    category: "database",
    categoryLabel: "Databases",
    tagline: "Cloud Warehouse",
    description:
      "Query plant operational metrics, energy consumption logs, and historical maintenance cost ledgers.",
    connected: false,
    type: "OAuth",
    toolsCount: 7,
    sampleTools: ["snowflake_run_query", "snowflake_get_tables"],
  },
];
export default function Page() {
  const { identity, prefs, update } = useConsole();
  const managed = !identity.evaluation && !identity.local;
  const rows = AVAILABLE_MCPS.filter((row) => !managed || !["github","google-workspace"].includes(row.id)).map((r) => ({
    ...r,
    name: r.name,
    type: r.categoryLabel,
    status:
      identity.evaluation && prefs.previewSources.includes(r.id)
        ? "Selected for preview"
        : "Not configured",
    record: r,
  }));
  return (
    <div className="ax-page">
      <PageTitle />
      {managed && <EnterpriseIntegrations />}
      <p className="ax-caption">
        {managed ? "Additional connector reference" : "Connector reference"}
      </p>
      <RecordBrowser
        rows={rows}
        renderName={(row) => <IntegrationName id={row.id} name={row.name} />}
        inspect={(row) => {
          const r = row.record;
          return (
            <>
              <h2>
                <IntegrationName id={row.id} name={row.name} />
              </h2>
              <Metadata
                fields={[
                  ["Connection method", r.type],
                  ["Category", r.categoryLabel],
                  [
                    "Configuration",
                    "Connector activation requires a server-side connection workflow.",
                  ],
                ]}
              />
              <p>{r.description}</p>
              {identity.evaluation && (
                <button
                  className="ax-btn"
                  aria-pressed={prefs.previewSources.includes(r.id)}
                  onClick={() =>
                    update((p) => ({
                      ...p,
                      previewSources: p.previewSources.includes(r.id)
                        ? p.previewSources.filter((id) => id !== r.id)
                        : [...p.previewSources, r.id],
                    }))
                  }
                >
                  {prefs.previewSources.includes(r.id)
                    ? "Remove preview selection"
                    : "Select for preview"}
                </button>
              )}
              <h3>Example operations</h3>
              <p>{r.sampleTools.join(", ")}</p>
            </>
          );
        }}
      />
    </div>
  );
}
