import { activeSessionToken, identityHeaders } from "./foundation";
import { deviceSignalHeaderValue } from "./device-policy";
/**
 * Axios.ai — API Gateway Client
 * Single entrypoint connecting client UI directly to the Python API Gateway.
 */

import { scopedGateway } from "./console-registry";

const GATEWAY_URL = (process.env.NEXT_PUBLIC_GATEWAY_URL ?? "http://localhost:8000").replace(/\/+$/, "");
export const gatewayNotice = "Organizational data access requires a tenant-authorized gateway.";
export function message(error:unknown){return error instanceof Error ? error.message : "The service is unavailable. Try again.";}
export class ConsoleRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}
export async function consoleRequest<T>(path:string,init:RequestInit={},requiresScope=true):Promise<T>{
 const token=activeSessionToken();
 if(!token||token==="eval_mock_token_local")throw Error("This Evaluation session is offline. Live service access is unavailable.");
 if(requiresScope&&!scopedGateway)throw Error(gatewayNotice);
 const headers=identityHeaders(token);
 if(typeof window!=="undefined"&&!headers.has("X-Axios-Device-Signals"))headers.set("X-Axios-Device-Signals",deviceSignalHeaderValue());
 new Headers(init.headers).forEach((v,k)=>headers.set(k,v));
 if(init.body && !(init.body instanceof FormData) && !headers.has("Content-Type"))headers.set("Content-Type","application/json");
 const extended=path==="assistant/chat"||path==="voice/transcribe"||path==="voice/answer"||(/^integrations\/(?:connections\/[^/]+(?:\/sync)?|runs\/[^/]+\/step)$/.test(path));
 const timeout=AbortSignal.timeout(extended?50000:12000);let response:Response;
 try{response=await fetch(GATEWAY_URL+"/api/v1/"+path,{...init,headers,credentials:"include",cache:"no-store",signal:init.signal?AbortSignal.any([init.signal,timeout]):timeout});}catch(e){if(init.signal?.aborted)throw e;throw Error("Service unavailable. Check the gateway connection and try again.");}
 if(response.status===401||response.status===403)throw new ConsoleRequestError("Access denied for this workspace.",response.status);
 if(!response.ok)throw new ConsoleRequestError(response.status===404?"This service or record is unavailable.":"Request failed ("+response.status+"). Try again.",response.status);
 return response.status===204?undefined as T:response.json();
}


export interface SearchRequestPayload {
  query: string;
  search_type?: "HYBRID" | "DENSE" | "SPARSE" | "EXACT";
  top_k?: number;
  filters?: {format?:string;page?:number;collection_id?:string;document_id?:string};
}

export interface RetrievalResultItem {
  chunk_id: string;
  document_name: string;
  section_path: string;
  page_number: number;
  content: string;
  score: number;
  document_id?:string;
  version_id?:string;
  version_number?:number;
  start_offset?:number;
  end_offset?:number;
  context?: {chunk_id:string;section_path:string;page_number:number;content:string}[];
  provenance?: {channel:string;rank:number;branch:number}[];
  bm25_score?: number;
  vector_score?: number;
}

export interface SearchResponseData {
  query: string;
  search_type: string;
  total_results: number;
  documents?: {document_id:string;version_id:string;title:string;passages:number;score:number}[];
  status?: "matched"|"ambiguous"|"insufficient_evidence";
  trace?: {degraded:string[];embedding_model?:string};
  execution_time_ms: number;
  results: RetrievalResultItem[];
}

export interface ReasoningRequestPayload {
  query: string;
  allow_external_knowledge?: boolean;
}

export interface CitationItem {
  citation_id: string;
  source_name: string;
  page_number: number;
  section_path: string;
  verbatim_quote?: string;
}

export interface ReasoningEvaluation {
  grounding_score: number;
  faithfulness_score: number;
  overall_confidence: number;
}

export interface ReasoningResponseData {
  session_id: string;
  user_query: string;
  intent_category: string;
  grounded_answer: string;
  evaluation: ReasoningEvaluation;
  citations: CitationItem[];
}

export async function executeSearch(payload:SearchRequestPayload,signal?:AbortSignal):Promise<SearchResponseData>{
 const r=await consoleRequest<{data:Omit<SearchResponseData,"results"> & {results:(RetrievalResultItem & {document_id?:string;metadata?:{filename?:string}})[]}}>("retrieve/search",{method:"POST",headers:{"Idempotency-Key":crypto.randomUUID()},body:JSON.stringify(payload),signal});
 if(!Array.isArray(r.data?.results))throw Error("The retrieval service returned an unreadable result.");
 return {...r.data,results:r.data.results.map(item=>({...item,document_name:item.document_name || item.metadata?.filename || item.document_id || "Source document"}))};
}
export async function executeReasoning(payload:ReasoningRequestPayload):Promise<ReasoningResponseData>{
 return (await consoleRequest<{data:ReasoningResponseData}>("reason/reason",{method:"POST",headers:{"Idempotency-Key":crypto.randomUUID()},body:JSON.stringify(payload)})).data;
}
export interface IngestionUploadResponse {
  document_id: string;
  logical_document_id: string;
  filename: string;
  file_hash: string;
  size_bytes: number;
  mime_type: string;
  processing_state: string;
  task_id: string;
}

export async function uploadIngestionDocument(file: File): Promise<IngestionUploadResponse> {
  const body = new FormData();
  body.append("file", file);
  const reply = await consoleRequest<{data: IngestionUploadResponse}>("ingest/documents/upload",{method:"POST",body});
  if (!reply.data?.document_id) throw Error("Missing upload receipt.");
  return reply.data;
}


export interface KnowledgePackageItem {
  okf_version: string;
  package_urn: string;
  title: string;
  description: string;
  version: string;
  domain: string;
  authors: string[];
  state: "DRAFT" | "VALIDATED" | "PUBLISHED" | "DEPRECATED" | "ARCHIVED";
  tenant_id: string;
  created_at: string;
  updated_at: string;
  metadata: Record<string, unknown>;
  documents: Array<{
    document_urn: string;
    title: string;
    category: string;
    content: string;
    tags: string[];
    references: string[];
    metadata: Record<string, unknown>;
  }>;
  relationships: Array<{
    source_urn: string;
    target_urn: string;
    relationship_type: string;
    properties: Record<string, unknown>;
  }>;
}

export async function fetchKnowledgePackages(params?: { domain?: string; state?: string; tag?: string; query?: string }): Promise<KnowledgePackageItem[]> {
  return (await consoleRequest<{packages: KnowledgePackageItem[]}>("knowledge/search",{method:"POST",body:JSON.stringify({...params,limit:50})})).packages;
}

export async function importKnowledgePackage(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return consoleRequest("knowledge/import",{method:"POST",body:JSON.stringify(payload)});
}

export async function transitionKnowledgeLifecycle(packageUrn: string, targetState: string): Promise<Record<string, unknown>> {
  return consoleRequest("knowledge/packages/lifecycle?package_urn="+encodeURIComponent(packageUrn),{method:"POST",body:JSON.stringify({target_state:targetState})});
}

export async function fetchKnowledgeAuditLogs(packageUrn: string): Promise<Array<Record<string, unknown>>> {
  return (await consoleRequest<{audit_trail:Record<string, unknown>[]}>("knowledge/packages/audit?package_urn="+encodeURIComponent(packageUrn))).audit_trail;
}


export interface ComplianceFindingItem {
  finding_id: string;
  document_id: string;
  package_urn?: string;
  rule_violated: string;
  rule_category: string;
  policy_reference: string;
  title: string;
  evidence: Array<{
    verbatim_quote: string;
    page_number?: number;
    section_path?: string;
    context_snippet?: string;
  }>;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFORMATIONAL";
  confidence: number;
  recommendation: string;
  timestamp: string;
  status: "OPEN" | "UNDER_REVIEW" | "RESOLVED" | "DISMISSED" | "EXEMPTED";
  reviewer?: string;
  is_deterministic: boolean;
  metadata: Record<string, unknown>;
}

export async function fetchComplianceDashboardOverview(): Promise<Record<string, unknown>> {
  return consoleRequest("compliance/dashboard");
}

export async function fetchComplianceFindings(params?: { document_id?: string; severity?: string; status?: string }): Promise<ComplianceFindingItem[]> {
  return (await consoleRequest<{findings:ComplianceFindingItem[]}>("compliance/findings?"+new URLSearchParams(params))).findings;
}

export async function triggerComplianceScan(documentId: string, content?: string, metadata?: Record<string, unknown>): Promise<Record<string, unknown>> {
  return consoleRequest("compliance/scan",{method:"POST",body:JSON.stringify({document_id:documentId,content,metadata})});
}

export async function fetchComplianceRules(): Promise<Array<Record<string, unknown>>> {
  return (await consoleRequest<{rules:Record<string, unknown>[]}>("compliance/rules")).rules;
}


export interface MaintenanceFindingItem {
  finding_id: string;
  equipment_id: string;
  asset_name: string;
  risk_score: number;
  failure_probability: number;
  failure_category: string;
  evidence: Array<{
    verbatim_quote: string;
    section_path?: string;
  }>;
  historical_pattern: string;
  recommended_action: string;
  estimated_priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFORMATIONAL";
  confidence: number;
  timestamp: string;
  status: string;
  metadata: Record<string, unknown>;
}

export async function fetchMaintenanceDashboardOverview(): Promise<Record<string, unknown>> {
  return consoleRequest("maintenance/dashboard");
}

export async function fetchMaintenanceFindings(params?: { equipment_id?: string; severity?: string }): Promise<MaintenanceFindingItem[]> {
  return (await consoleRequest<{findings:MaintenanceFindingItem[]}>("maintenance/findings?"+new URLSearchParams(params))).findings;
}

export async function triggerMaintenanceAnalysis(equipmentId: string, rawContent?: string): Promise<Record<string, unknown>> {
  return consoleRequest("maintenance/analyze",{method:"POST",body:JSON.stringify({equipment_id:equipmentId,raw_content:rawContent})});
}


export async function fetchGatewayHealth(): Promise<Record<string, unknown>> {
  try {
    const res = await fetch(`${GATEWAY_URL}/__gateway/health`);
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // return offline status
  }
  return { status: "offline", gateway: "disconnected" };
}

// --------------------------------------------------
// AXIOS WORKFORCE COPILOT / ASSISTANT SERVICE API
// --------------------------------------------------
export interface AssistantConversation { conversation_id:string; title:string }
export interface AssistantMessage {state?:string;role:string;content:string;message_id?:string;citations?:{source_title:string;snippet:string;document_id?:string;version_id?:string;page?:number}[];suggested_followups?:string[];tool_calls?:{tool_name:string;output_summary:string}[];requires_approval?:boolean}
export interface AssistantReply extends AssistantMessage { answer:string; conversation_id:string }
export function sendAssistantChatMessage(payload:{conversation_id?:string;message:string;model?:string;mode?:string;explanation_style?:string;allow_external_search?:boolean}){
 return consoleRequest<AssistantReply>("assistant/chat",{method:"POST",headers:{"Idempotency-Key":crypto.randomUUID()},body:JSON.stringify(payload)},false);
}
export async function fetchAssistantConversations(signal?:AbortSignal){
 return (await consoleRequest<{conversations:AssistantConversation[]}>("assistant/conversations",{signal},false)).conversations;
}
export function fetchAssistantConversationDetail(id:string,signal?:AbortSignal){
 return consoleRequest<{messages:AssistantMessage[]}>("assistant/conversations/"+encodeURIComponent(id),{signal},false);
}
export async function fetchAssistantModels(signal?:AbortSignal){
 return (await consoleRequest<{available_models:{id:string;name:string}[]}>("assistant/models",{signal},false)).available_models;
}
export function submitAssistantFeedback(messageId:string,rating:number,comment?:string){
 return consoleRequest("assistant/feedback",{method:"POST",body:JSON.stringify({message_id:messageId,rating,comment})},false);
}
// ── Public Website Forms Persistence (Isolated Intake Tables) ────────────────

export async function submitDemoRequest(payload: {
  firstName: string;
  lastName: string;
  email: string;
  company: string;
  companySize?: string;
  phone?: string;
  country?: string;
  sparkedInterest?: string;
}): Promise<{ success: boolean; message: string; submission_id?: string }> {
  const body = JSON.stringify(payload);
  const res = await fetch(`${GATEWAY_URL}/api/v1/forms/demo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
  });
  if (!res.ok) throw Error("Submission unavailable. Please try again.");
  return res.json();
}

export async function submitCareerApplication(payload: {
  name: string;
  email: string;
  phone?: string;
  linkedin?: string;
  department?: string;
  portfolioOrGithub?: string;
  desiredRole?: string;
  cvFileName?: string;
  messageToAxiosTeam?: string;
}): Promise<{ success: boolean; message: string; submission_id?: string }> {
  const body = JSON.stringify(payload);
  const res = await fetch(`${GATEWAY_URL}/api/v1/forms/career`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
  });
  if (!res.ok) throw Error("Submission unavailable. Please try again.");
  return res.json();
}

export async function submitContactInquiry(payload: {
  name: string;
  email: string;
  company?: string;
  phone?: string;
  industry?: string;
  company_size?: string;
  message: string;
}): Promise<{ success: boolean; message: string; submission_id?: string }> {
  const body = JSON.stringify(payload);
  const res = await fetch(`${GATEWAY_URL}/api/v1/forms/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
  });
  if (!res.ok) throw Error("Submission unavailable. Please try again.");
  return res.json();
}

// ── Dual Authentication Service (Port 8008) ───────────────────────────────────

const AUTH_DIRECT = process.env.NEXT_PUBLIC_AUTH_URL || "http://localhost:8008";

export interface UserTokenResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  user_id: string;
  email: string;
  full_name: string;
  role: string;
  status?: string;
  organization?: string;
}

export interface EvolutionSessionData {
  access_token: string;
  token_type: string;
  expires_in_seconds: number;
  session_id: string;
  demo_user: string;
  role: string;
  scope: string;
  queries_allocated: number;
  queries_remaining: number;
}

export interface EvolutionStatusData {
  active: boolean;
  session_id: string;
  role: string;
  scope: string;
  queries_remaining: number;
  features_permitted: string[];
  features_restricted: string[];
}

export async function loginUser(email: string, password: string): Promise<UserTokenResponse> {
  const res = await fetch(`${AUTH_DIRECT}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Invalid credentials.");
  }
  return res.json();
}

export async function registerUser(payload: {
  email: string;
  password: string;
  full_name: string;
  organization?: string;
}): Promise<Record<string, unknown>> {
  const res = await fetch(`${AUTH_DIRECT}/api/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Registration failed.");
  }
  return res.json();
}

export async function verifyOTP(email: string, otp_code: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${AUTH_DIRECT}/api/v1/auth/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, otp_code }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Invalid or expired verification code.");
  }
  return res.json();
}

export async function fetchUserProfile(token: string): Promise<{ user_id: string; email: string; full_name: string; role: string; organization?: string }> {
  const res = await fetch(`${AUTH_DIRECT}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch user profile.");
  return res.json();
}

export async function getWorkOSAuthorizeUrl(redirectUri: string, provider = "authkit"): Promise<string> {
  const params = new URLSearchParams({ redirect_uri: redirectUri, provider });
  const res = await fetch(`${AUTH_DIRECT}/api/v1/auth/workos/authorize?${params.toString()}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to initiate WorkOS SSO.");
  }
  const data = await res.json();
  return data.authorization_url;
}

export async function exchangeWorkOSCode(code: string): Promise<UserTokenResponse> {
  const res = await fetch(`${AUTH_DIRECT}/api/v1/auth/workos/callback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to exchange WorkOS authorization code.");
  }
  return res.json();
}

export async function launchEvolutionDemoSession(
  payloadOrEmail?:
    | string
    | {
        email: string;
        fullName: string;
        phoneNumber: string;
        organization?: string;
      },
  organization?: string
): Promise<EvolutionSessionData> {
  const bodyPayload =
    typeof payloadOrEmail === "object" && payloadOrEmail !== null
      ? {
          demo_email: payloadOrEmail.email,
          full_name: payloadOrEmail.fullName,
          phone_number: payloadOrEmail.phoneNumber,
          demo_organization: payloadOrEmail.organization || `${payloadOrEmail.fullName}'s Preview`,
          purpose: "Evaluation Sandbox",
        }
      : {
          demo_email: payloadOrEmail,
          demo_organization: organization || "Evolution Demo Workspace",
          purpose: "Evaluation Sandbox",
        };

  const res = await fetch(`${AUTH_DIRECT}/api/v1/auth/evolution/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(bodyPayload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to initialize Evolution demo session.");
  }
  return res.json();
}

export async function verifyEvolutionDemoSession(token: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${AUTH_DIRECT}/api/v1/auth/evolution/verify`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Evolution demo session is invalid or has expired.");
  return res.json();
}

export async function fetchEvolutionDemoStatus(token: string): Promise<EvolutionStatusData> {
  const res = await fetch(`${AUTH_DIRECT}/api/v1/auth/evolution/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to retrieve Evolution demo status.");
  return res.json();
}

export async function validateSessionToken(token: string): Promise<{
  valid: boolean;
  type?: "organizational" | "evolution";
  user?: unknown;
}> {
  if (!token || token === "eval_mock_token_local" || localStorage.getItem("axios_session_type") === "evolution") return { valid: false };
  try {
    const profile = await fetchUserProfile(token);
    if (profile && profile.user_id) {
      return { valid: true, type: "organizational", user: profile };
    }
  } catch {}
  return { valid: false };
}
