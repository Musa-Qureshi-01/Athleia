"use client";
import type { ConsoleIdentity } from "./console-registry";
import { evaluationKey, evaluationScope } from "./evaluation";

export interface CorpusDocument {
  id: string;
  name: string;
  size: string;
  type: string;
  uploadedAt: string;
  contentSnippet?: string;
  fileUrl?: string;
  state?: string;
  chunks: Array<{
    id: string;
    text: string;
    section: string;
    page: number;
    score: number;
  }>;
}

const DEFAULT_DOCUMENTS: CorpusDocument[] = [
  {
    id: "doc_sys_design_01",
    name: "System_Architecture_&_Design_Specification.pdf",
    size: "1.85 MB",
    type: "Engineering Spec",
    uploadedAt: "10:15 AM",
    contentSnippet:
      "System Design for Enterprise Distributed Architecture and API Gateway routing.",
    chunks: [
      {
        id: "chk_sys_01",
        text: "System Design Overview: Axios is structured around microservices including Ingestion (8003), Retrieval (8001), Grounded Reasoning (8002), and an Enterprise API Gateway (8000). All internal traffic passes through the Gateway for rate limiting, circuit breaking, and trace propagation.",
        section: "1.0 Architecture & Gateway Topology",
        page: 1,
        score: 0.96,
      },
      {
        id: "chk_sys_02",
        text: "High Availability & Fault Tolerance: The Gateway implements a 3-state Circuit Breaker (CLOSED, OPEN, HALF-OPEN) and exponential backoff retry policies for idempotent GET requests to guarantee zero system design single points of failure.",
        section: "2.3 Fault Tolerance & Circuit Breaker",
        page: 4,
        score: 0.91,
      },
      {
        id: "chk_sys_03",
        text: "Hybrid Vector & BM25 Search Design: The retrieval engine pairs 384-dimensional dense embeddings with rank-bm25 exact keyword matching, applying Reciprocal Rank Fusion (RRF) to rank passages.",
        section: "3.1 Hybrid Search Pipeline",
        page: 7,
        score: 0.88,
      },
    ],
  },
  {
    id: "doc_pid_4012",
    name: "PND-4012_PUMP_STATION_PID.pdf",
    size: "3.20 MB",
    type: "P&ID Diagram",
    uploadedAt: "09:30 AM",
    contentSnippet:
      "Cooling Water Station 101 P&ID schematic showing Pump P-101A and PT-101.",
    chunks: [
      {
        id: "chk_pid_01",
        text: "Centrifugal Pump P-101A is monitored by Pressure Transmitter PT-101 in Cooling Water Station 101. Standard operating suction pressure is 150 PSI.",
        section: "Title Block > Equipment Overview",
        page: 1,
        score: 0.95,
      },
      {
        id: "chk_pid_02",
        text: 'Emergency Valve VLV-302 controls the isolation boundary on process line 6"-CW-101-CS150 in Cooling Water Station 101.',
        section: "Isolation Boundary Diagram",
        page: 1,
        score: 0.92,
      },
    ],
  },
];

const libraryKey = evaluationKey("library");
export function getCorpusDocuments(
  identity?: ConsoleIdentity,
): CorpusDocument[] {
  if (!identity?.local || evaluationScope() !== identity.scope) return [];
  const saved = sessionStorage.getItem(libraryKey);
  return saved ? (JSON.parse(saved) as CorpusDocument[]) : DEFAULT_DOCUMENTS;
}
export function saveCorpusDocuments(
  docs: CorpusDocument[],
  identity: ConsoleIdentity,
) {
  if (!identity.local || evaluationScope() !== identity.scope)
    throw Error("This evaluation has ended.");
  try {
    sessionStorage.setItem(libraryKey, JSON.stringify(docs));
  } catch {
    throw Error("The evaluation library is full. Remove a file and try again.");
  }
  window.dispatchEvent(new Event("axios-library"));
}
export async function addCorpusDocument(file: File, identity: ConsoleIdentity) {
  if (!identity.local)
    throw Error("Use the workspace library for live uploads.");
  if (file.size > 1024 * 1024)
    throw Error("Choose a file of 1 MB or less for this preview.");
  const plainText = /\.(txt|md|csv)$/i.test(file.name);
  const type = plainText ? "text/plain" : file.type;
  const safePreviewType =
    /^(text\/plain|application\/pdf|image\/(png|jpeg|gif|webp|avif))$/.test(
      type,
    )
      ? type
      : "application/octet-stream";
  const fileUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("Could not read this file."));
    reader.readAsDataURL(new Blob([file], { type: safePreviewType }));
  });
  const id = crypto.randomUUID();
  const text = plainText ? (await file.text()).slice(0, 24000) : "";
  const chunks = text.match(/[\s\S]{1,1200}/g) ?? [];
  const doc: CorpusDocument = {
    id,
    name: file.name,
    type: safePreviewType,
    uploadedAt: new Date().toLocaleDateString(),
    size: (file.size / 1024).toFixed(1) + " KB",
    fileUrl,
    state: "Local file",
    chunks: chunks.map((part, index) => ({
      id: `${id}:${index}`,
      text: part,
      section: "Local text excerpt",
      page: 1,
      score: 0.8,
    })),
  };
  saveCorpusDocuments([doc, ...getCorpusDocuments(identity)], identity);
  return doc;
}
