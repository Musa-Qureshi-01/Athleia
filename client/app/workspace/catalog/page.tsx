"use client";
import Link from "next/link";

import { PageTitle } from "@/components/workspace/ConsoleUI";
import { RecordBrowser, Metadata } from "@/components/workspace/RecordBrowser";
interface ServiceDefinition {
  id: string;
  name: string;
  category:
    | "Intelligence & Reasoning"
    | "Knowledge & Retrieval"
    | "Governance & Reliability"
    | "Platform & Security";
  description: string;
  route: string;
  status: "Operational" | "Active" | "Monitoring";
  components: Array<{
    name: string;
    description: string;
    type: "Engine" | "Algorithm" | "Pipeline" | "Model" | "Security";
    tag?: string;
  }>;
}

const SERVICES_CATALOG: ServiceDefinition[] = [
  {
    id: "svc-assistant",
    name: "Workforce Copilot & Conversational Agent",
    category: "Intelligence & Reasoning",
    description:
      "Autonomous multi-tool conversational assistant with citation verification, operator troubleshooting, and procedural guidance.",
    route: "/workspace/assistant",
    status: "Operational",
    components: [
      {
        name: "Conversational Agent Loop",
        description:
          "Orchestrates multi-turn dialogue, tool calls, and grounded evidence retrieval.",
        type: "Engine",
        tag: "ReAct Loop",
      },
      {
        name: "Citation Attribution Scorer",
        description:
          "Extracts document snippets, evaluates grounding scores, and highlights source pages.",
        type: "Security",
        tag: "Zero Hallucination",
      },
      {
        name: "Procedural Synthesis Engine",
        description:
          "Converts raw engineering P&ID documentation into step-by-step checklists.",
        type: "Engine",
      },
    ],
  },
  {
    id: "svc-retrieval",
    name: "Hybrid Semantic Retrieval Service",
    category: "Knowledge & Retrieval",
    description:
      "Multi-modal vector embeddings paired with BM25 lexical keyword matching and Reciprocal Rank Fusion.",
    route: "/workspace/search",
    status: "Operational",
    components: [
      {
        name: "Dense Vector Embedding Index",
        description:
          "384-dimensional dense semantic vectors with cosine similarity matching.",
        type: "Model",
        tag: "384-d Cosine",
      },
      {
        name: "BM25 Lexical Keyword Ranker",
        description:
          "Exact term frequency index optimized for technical equipment IDs and part numbers.",
        type: "Algorithm",
        tag: "Rank-BM25",
      },
      {
        name: "Reciprocal Rank Fusion (RRF)",
        description:
          "Merges dense semantic and BM25 sparse rankings with constant-dampened weights.",
        type: "Algorithm",
      },
      {
        name: "P&ID Coordinate Chunk Retriever",
        description:
          "Locates precise visual quadrant coordinates on CAD drawings for highlighted inspection.",
        type: "Pipeline",
      },
    ],
  },
  {
    id: "svc-reasoning",
    name: "Grounded Industrial Reasoning Service",
    category: "Intelligence & Reasoning",
    description:
      "Multi-tool execution and formal logic evaluation enforcing strict zero external knowledge policies.",
    route: "/workspace/intelligence",
    status: "Operational",
    components: [
      {
        name: "Zero External Knowledge Policy Guard",
        description:
          "Prevents LLM parametric hallucinations by rejecting queries without document grounding.",
        type: "Security",
        tag: "Boundary Enforcer",
      },
      {
        name: "Formal Claim Verifier",
        description:
          "Cross-checks mathematical units, pressure thresholds, and valve states against specs.",
        type: "Engine",
      },
    ],
  },
  {
    id: "svc-ingestion",
    name: "Document Ingestion & Parsing Pipeline",
    category: "Knowledge & Retrieval",
    description:
      "End-to-end OCR, multi-page PDF decomposition, table structure parsing, and CAD symbol extraction.",
    route: "/workspace/documents",
    status: "Operational",
    components: [
      {
        name: "P&ID Symbol Vectorizer",
        description:
          "Identifies valves, pumps, transmitters, and pipe connections in engineering drawings.",
        type: "Pipeline",
        tag: "CAD / P&ID",
      },
      {
        name: "Table & Schedule Reconstructor",
        description:
          "Preserves tabular structure in technical datasheets for precise relational querying.",
        type: "Pipeline",
      },
      {
        name: "Automated Metadata & Asset Tagger",
        description:
          "Extracts equipment tags (PT-101, P-101A) and builds relational linkage keys.",
        type: "Engine",
      },
    ],
  },
  {
    id: "svc-compliance",
    name: "Compliance Intelligence Core",
    category: "Governance & Reliability",
    description:
      "Automated regulatory audits checking operational SOPs against OSHA 1910 and ISO 45001 safety clauses.",
    route: "/workspace/compliance",
    status: "Operational",
    components: [
      {
        name: "Zero-Token Deterministic Rule Engine",
        description:
          "Evaluates exact regulatory requirements with sub-millisecond rule evaluation.",
        type: "Engine",
        tag: "Zero-Token",
      },
      {
        name: "OSHA 1910 Process Safety Standard",
        description:
          "Audits emergency isolation, hazardous chemical containment, and pressure limits.",
        type: "Security",
        tag: "OSHA 1910",
      },
      {
        name: "ISO 45001 Occupational Health Auditor",
        description:
          "Verifies mandatory operator safety sign-offs, protective equipment, and inspection intervals.",
        type: "Security",
        tag: "ISO 45001",
      },
    ],
  },
  {
    id: "svc-maintenance",
    name: "Predictive Maintenance & Reliability Service",
    category: "Governance & Reliability",
    description:
      "Real-time telemetry stream processing, vibration harmonic FFT decomposition, and MTBF forecasting.",
    route: "/workspace/maintenance",
    status: "Operational",
    components: [
      {
        name: "Vibration FFT Spectral Analyzer",
        description:
          "Identifies 1X, 2X, and high-frequency harmonics indicating unbalance and bearing wear.",
        type: "Algorithm",
        tag: "FFT Spectral",
      },
      {
        name: "Weibull Failure Rate Forecaster",
        description:
          "Estimates remaining useful life and failure probabilities before threshold breach.",
        type: "Model",
        tag: "MTBF Forecaster",
      },
      {
        name: "Telemetry Anomaly Trigger",
        description:
          "Monitors streaming pressure, temperature, and RPM sensors against nominal envelopes.",
        type: "Engine",
      },
    ],
  },
  {
    id: "svc-knowledge",
    name: "Enterprise Knowledge Base (Google OKF)",
    category: "Knowledge & Retrieval",
    description:
      "Standardized entity-relationship knowledge graph storing engineering taxonomies and component specs.",
    route: "/workspace/knowledge",
    status: "Operational",
    components: [
      {
        name: "Google OKF v1.0 Graph Standard",
        description:
          "Represents entities, relationships, attributes, and temporal validity intervals.",
        type: "Engine",
        tag: "Google OKF",
      },
      {
        name: "Relational Taxonomy Mapper",
        description:
          "Connects operational units (Boiler Plant 101) to sub-systems, pumps, and valves.",
        type: "Engine",
      },
    ],
  },
  {
    id: "svc-auth",
    name: "Authentication & Granular RBAC Service",
    category: "Platform & Security",
    description:
      "WorkOS Dual Authentication provider separating enterprise corporate accounts from demo sandboxes.",
    route: "/workspace/admin",
    status: "Operational",
    components: [
      {
        name: "WorkOS Dual Context Provider",
        description:
          "Cryptographically isolated JWT signature keys guaranteeing zero credential crossover.",
        type: "Security",
        tag: "WorkOS SSO",
      },
      {
        name: "Granular RBAC Enforcer",
        description:
          "Strict role enforcement across Super Admin, Engineer, Auditor, and Member tiers.",
        type: "Security",
        tag: "RBAC Enforcer",
      },
    ],
  },
];
export default function Page() {
  const rows = SERVICES_CATALOG.map((r) => ({
    ...r,
    name: r.name,
    type: r.category,
    status: "Reference",
    record: r,
  }));
  return (
    <div className="ax-page">
      <PageTitle />
      <p className="ax-caption">
        Technical reference · Service registration and runtime health are
        unverified.
      </p>
      <RecordBrowser
        rows={rows}
        inspect={(row) => {
          const r = row.record;
          return (
            <>
              <h2>{row.name}</h2>
              <Metadata
                fields={[
                  ["Category", r.category],
                  ["Description", r.description],
                ]}
              />
              {r.components.map((c) => (
                <section key={c.name}>
                  <h3>{c.name}</h3>
                  <p>{c.description}</p>
                </section>
              ))}
              <Link className="ax-text-link" href={r.route}>
                Open related application →
              </Link>
            </>
          );
        }}
      />
    </div>
  );
}
