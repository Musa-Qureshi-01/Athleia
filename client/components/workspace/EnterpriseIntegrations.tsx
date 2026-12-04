"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { consoleRequest, message } from "@/lib/api";
import { McpLogoDispatcher } from "@/components/visuals/McpLogos";
import { State } from "./ConsoleUI";

const names: Record<string, string> = {
  "google-drive": "Google Drive",
  github: "GitHub",
  search: "Search",
  documents: "Document Intelligence",
  knowledge_graph: "Knowledge Explorer",
  assets: "Asset Intelligence",
  metadata_search: "Search Data Catalog",
  metadata_lineage: "Read Data Lineage",
  metadata_quality: "Read Data Quality",
  sync_source: "Synchronize source",
  create_issue: "Create reviewed issue",
};
const label = (value: string) => names[value] ?? value.replaceAll("_", " ");
const mcpUrl =
  process.env.NEXT_PUBLIC_AXIOS_MCP_URL || "http://127.0.0.1:8011/mcp";

type Provider = { id: string; configured: boolean };
type Source = {
  id: string;
  connector: string;
  external_id: string;
  state: string;
  checkpoint: string | null;
  last_success: string | null;
  expires_at: string | null;
};
type Connections = {
  sources: Source[];
  providers: Provider[];
  can_manage: boolean;
};
type Token = {
  id: string;
  tools: string[];
  expires_at: string;
  revoked_at?: string;
};
type Mcp = {
  transport_reachable: boolean;
  servers: { id: string; label: string; transport: string }[];
  tools: { name: string; description: string; inputSchema: object }[];
  grants: Token[];
};
type Action = { tool: string; arguments: Record<string, unknown> };
type Run = {
  id: string;
  state: string;
  steps: Action[];
  next_step: number;
  receipts: { tool: string; state: string; count?: number }[];
  argument_digest?: string;
};
type Receipt = { state: string; provider_revoked?: boolean; result?: object };

function post<T>(path: string, body?: object) {
  return consoleRequest<T>("integrations/" + path, {
    method: "POST",
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function EnterpriseIntegrations() {
  const [connections, setConnections] = useState<Connections>();
  const [mcp, setMcp] = useState<Mcp>();
  const [runs, setRuns] = useState<Run[]>();
  const [tab, setTab] = useState(() =>
    typeof location !== "undefined" &&
    new URLSearchParams(location.search).get("view") === "runs"
      ? "Workflow runs"
      : "Connections",
  );
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [provider, setProvider] = useState("github");
  const [target, setTarget] = useState("");
  const [grants, setGrants] = useState<string[]>([]);
  const [token, setToken] = useState("");
  const [actions, setActions] = useState<Action[]>([]);
  const runAttempt = useRef<{ steps: string; key: string } | null>(null);
  const [tool, setTool] = useState("search");
  const [argument, setArgument] = useState("");
  const [toolResult, setToolResult] = useState<object>();

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const tasks = [
      consoleRequest<Connections>("integrations/connections", options).then(
        (data) => {
          if (!controller.signal.aborted) setConnections(data);
        },
      ),
      consoleRequest<Mcp>("integrations/mcp", options).then((data) => {
        if (!controller.signal.aborted) setMcp(data);
      }),
      consoleRequest<Run[]>("integrations/runs", options).then((data) => {
        if (!controller.signal.aborted) setRuns(data);
      }),
    ];
    Promise.all(tasks)
      .then(() => {
        if (!controller.signal.aborted) setLoadError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(message(error));
      });
    return () => controller.abort();
  }, [refresh]);

  async function act(operation: () => Promise<string>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setStatus("");
    try {
      setStatus(await operation());
      setRefresh((value) => value + 1);
    } catch (error) {
      setStatus(message(error));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function startOAuth(event: FormEvent) {
    event.preventDefault();
    void act(async () => {
      const response = await post<{ authorization_url: string }>(
        "oauth/start",
        { provider, target },
      );
      location.assign(response.authorization_url);
      return "Opening provider authorization…";
    });
  }

  function appendAction(event: FormEvent) {
    event.preventDefault();
    if (actions.length >= 4) return;
    const field =
      tool === "search"
        ? "query"
        : tool === "knowledge_graph"
          ? "document_id"
          : tool === "sync_source"
            ? "source_id"
            : tool === "create_issue" ? "title" : "";
    setActions([
      ...actions,
      { tool, arguments: field ? { [field]: argument.trim() } : {} },
    ]);
    setArgument("");
  }

  return (
    <section className="ax-stack" aria-label="Enterprise integrations">
      <div className="ax-tabs">
        {["Connections", "MCP access", "Workflow runs"].map((item) => (
          <button
            key={item}
            aria-pressed={tab === item}
            onClick={() => {
              setTab(item);
              setToken("");
              setStatus("");
              setToolResult(undefined);
            }}
          >
            {item}
          </button>
        ))}
      </div>
      {loadError && (
        <State title="Could not load integration services">
          {loadError}{" "}
          <button className="ax-btn" onClick={() => setRefresh((n) => n + 1)}>
            Retry
          </button>
        </State>
      )}
      {status && <p role="status">{status}</p>}
      {tab === "Connections" && (
        <div className="ax-split">
          <section className="ax-panel ax-form">
            <h2>Source connections</h2>
            {!connections && !loadError && (
              <p role="status">Loading connections…</p>
            )}
            {connections?.sources.length === 0 && (
              <p>No sources are connected to your workspace account.</p>
            )}
            {connections?.sources.map((source) => (
              <article key={source.id} className="ax-panel">
                <h3>
                  <McpLogoDispatcher
                    id={
                      source.connector === "google-drive"
                        ? "google-workspace"
                        : source.connector
                    }
                  />{" "}
                  {label(source.connector)}
                </h3>
                <p className="break-all">{source.external_id}</p>
                <p>
                  {label(source.state)}
                  {source.last_success
                    ? " · Last sync " +
                      new Date(source.last_success).toLocaleString()
                    : ""}
                </p>
                {source.checkpoint && (
                  <p className="break-all">Revision {source.checkpoint}</p>
                )}
                {connections.can_manage && (
                  <div className="ax-toolbar">
                    <button
                      className="ax-btn"
                      disabled={busy || source.state === "disconnected"}
                      onClick={() =>
                        void act(async () => {
                          const result = await post<Receipt>(
                            `connections/${source.id}/sync`,
                          );
                          return result.state === "queued"
                            ? "Source revision queued for ingestion."
                            : label(result.state);
                        })
                      }
                    >
                      Sync source
                    </button>
                    <button
                      className="ax-btn"
                      disabled={busy || !source.expires_at}
                      onClick={() =>
                        void act(async () => {
                          if (
                            !confirm(
                              "Disconnect this source and revoke its provider credential?",
                            )
                          )
                            return "";
                          const result = await consoleRequest<Receipt>(
                            `integrations/connections/${source.id}`,
                            { method: "DELETE" },
                          );
                          return result.provider_revoked
                            ? "Source disconnected and provider credential revoked."
                            : "Source disconnected. Provider revocation could not be confirmed.";
                        })
                      }
                    >
                      Disconnect
                    </button>
                  </div>
                )}
              </article>
            ))}
          </section>
          <section className="ax-panel">
            <h2>Connect a source</h2>
            <p>
              Import one selected file. Its Axios copy is visible to the
              connection owner while access remains verified.
            </p>
            {connections?.can_manage && (
              <form className="ax-form" onSubmit={startOAuth}>
                <label>
                  Provider
                  <select
                    value={provider}
                    onChange={(e) => {
                      setProvider(e.target.value);
                      setTarget("");
                    }}
                  >
                    {connections.providers.map((item) => (
                      <option key={item.id} value={item.id}>
                        {label(item.id)}
                        {item.configured ? "" : " · Setup required"}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {provider === "github"
                    ? "Repository file path"
                    : "Drive file ID"}
                  <input
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder={
                      provider === "github"
                        ? "organization/repository/path/to/file.md"
                        : "File ID from Drive"
                    }
                    required
                    maxLength={400}
                  />
                </label>
                <button
                  className="ax-btn primary"
                  disabled={
                    busy ||
                    !connections.providers.find((item) => item.id === provider)
                      ?.configured
                  }
                >
                  Authorize with {label(provider)}
                </button>
              </form>
            )}
          </section>
        </div>
      )}
      {tab === "MCP access" && (
        <div className="ax-split">
          <section className="ax-panel ax-form">
            <h2>Tool permissions</h2>
            {mcp && (
              <p>
                {mcp.transport_reachable
                  ? "Local MCP transport reachable"
                  : "Local MCP transport unavailable"}
              </p>
            )}
            <p>
              Streamable HTTP endpoint{" "}
              <code className="break-all">{mcpUrl}</code>
            </p>
            {mcp?.servers.map((server) => (
              <p key={server.id}>
                {server.label} · {label(server.transport)}
              </p>
            ))}
            {mcp?.tools.map((item) => (
              <div key={item.name}>
                <label>
                  <input
                    type="checkbox"
                    checked={grants.includes(item.name)}
                    onChange={(e) =>
                      setGrants(
                        e.target.checked
                          ? [...grants, item.name]
                          : grants.filter((x) => x !== item.name),
                      )
                    }
                  />{" "}
                  {label(item.name)}
                </label>
                <p>{item.description}</p>
                <details>
                  <summary>Input schema</summary>
                  <pre className="whitespace-pre-wrap break-all">
                    {JSON.stringify(item.inputSchema, null, 2)}
                  </pre>
                </details>
              </div>
            ))}
            <button
              className="ax-btn primary"
              disabled={busy || grants.length === 0}
              onClick={() =>
                void act(async () => {
                  const response = await post<Token & { token: string }>(
                    "mcp/grants",
                    { tools: grants },
                  );
                  setToken(response.token);
                  return "Access token created. Copy it into your MCP client as a bearer token.";
                })
              }
            >
              Create temporary access token
            </button>
            {token && (
              <div className="ax-form">
                <label>
                  Token shown once
                  <input type="password" readOnly value={token} />
                </label>
                <button
                  className="ax-btn"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(token)
                      .then(() => setStatus("Token copied."))
                      .catch(() => setStatus("Clipboard access unavailable."))
                  }
                >
                  Copy token
                </button>
              </div>
            )}
          </section>
          <section className="ax-panel ax-form">
            <h2>Issued access</h2>
            {mcp?.grants.length === 0 && <p>No tokens issued.</p>}
            {mcp?.grants.map((grant) => (
              <article key={grant.id}>
                <h3>{grant.tools.map(label).join(", ")}</h3>
                <p>
                  {grant.revoked_at
                    ? "Revoked"
                    : new Date(grant.expires_at) <= new Date()
                      ? "Expired"
                      : "Expires " +
                        new Date(grant.expires_at).toLocaleString()}
                </p>
                <button
                  className="ax-btn"
                  disabled={busy || !!grant.revoked_at}
                  onClick={() =>
                    void act(async () => {
                      await consoleRequest(
                        `integrations/mcp/grants/${grant.id}`,
                        { method: "DELETE" },
                      );
                      setToken("");
                      return "Access revoked.";
                    })
                  }
                >
                  Revoke token
                </button>
              </article>
            ))}
          </section>
        </div>
      )}
      {tab === "Workflow runs" && (
        <div className="ax-split">
          <section className="ax-panel ax-form">
            <h2>New workflow</h2>
            <p>Choose up to four actions. Each step has its own checkpoint.</p>
            <form className="ax-form" onSubmit={appendAction}>
              <label>
                Action
                <select
                  value={tool}
                  onChange={(e) => {
                    setTool(e.target.value);
                    setArgument("");
                  }}
                >
                  {mcp?.tools.map((item) => (
                    <option key={item.name} value={item.name}>
                      {label(item.name)}
                    </option>
                  ))}
                  {connections?.can_manage && (
                    <option value="sync_source">Synchronize source</option>
                  )}
                  {connections?.can_manage && <option value="create_issue">Create reviewed issue</option>}
                </select>
              </label>
              {tool === "sync_source" ? (
                <label>
                  Source
                  <select
                    value={argument}
                    required
                    onChange={(e) => setArgument(e.target.value)}
                  >
                    <option value="">Choose a source</option>
                    {connections?.sources
                      .filter((item) => item.expires_at)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.external_id}
                        </option>
                      ))}
                  </select>
                </label>
              ) : (
                ["search", "knowledge_graph", "create_issue"].includes(tool) && (
                  <label>
                    {tool === "search" ? "Search query" : tool === "create_issue" ? "Issue title" : "Document UUID"}
                    <input
                      value={argument}
                      onChange={(e) => setArgument(e.target.value)}
                      maxLength={400}
                      required
                    />
                  </label>
                )
              )}
              <button
                className="ax-btn"
                disabled={busy || actions.length >= 4 || !mcp}
              >
                Add step
              </button>
            </form>
            {actions.length > 0 && (
              <ol>
                {actions.map((item, index) => (
                  <li key={index}>
                    {label(item.tool)}{" "}
                    <button
                      className="ax-btn"
                      onClick={() =>
                        setActions(
                          actions.filter((_, entry) => entry !== index),
                        )
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <button
              className="ax-btn primary"
              disabled={busy || !actions.length}
              onClick={() =>
                void act(async () => {
                  const steps = JSON.stringify(actions);
                  const key = runAttempt.current?.steps === steps ? runAttempt.current.key : crypto.randomUUID();
                  runAttempt.current = { steps, key };
                  await post("runs", {
                    request_id: key,
                    steps: actions,
                  });
                  runAttempt.current = null;
                  setActions([]);
                  return "Workflow ready.";
                })
              }
            >
              Create workflow
            </button>
          </section>
          <section className="ax-panel ax-form">
            <h2>Execution history</h2>
            {runs?.length === 0 && <p>No workflows yet.</p>}
            {runs?.map((run) => (
              <article key={run.id} className="ax-panel ax-form">
                <h3>
                  {label(run.state)} · {run.next_step}/{run.steps.length} steps
                </h3>
                {run.receipts.map((receipt, index) => (
                  <p key={index}>
                    {label(receipt.tool)} · {label(receipt.state)}{" "}
                    {receipt.count !== undefined
                      ? `· ${receipt.count} results`
                      : ""}
                  </p>
                ))}
                {run.state === "awaiting_approval" && (
                  <>
                    <p>Approve this exact action</p>
                    <pre className="whitespace-pre-wrap break-all">
                      {JSON.stringify(run.steps[run.next_step], null, 2)}
                    </pre>
                    {run.argument_digest && (
                      <button
                        className="ax-btn"
                        disabled={busy}
                        onClick={() =>
                          void act(async () => {
                            await post(`runs/${run.id}/approve`, {
                              step: run.next_step,
                              argument_digest: run.argument_digest,
                            });
                            return "Action approved. Resume the workflow to execute it.";
                          })
                        }
                      >
                        Approve action
                      </button>
                    )}
                  </>
                )}
                {run.state === "ready" && (
                  <button
                    className="ax-btn primary"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        const result = await post<Receipt>(
                          `runs/${run.id}/step`,
                          { step: run.next_step },
                        );
                        setToolResult(result.result);
                        return label(result.state);
                      })
                    }
                  >
                    Run next step
                  </button>
                )}
                {["ready", "awaiting_approval"].includes(run.state) && (
                  <button
                    className="ax-btn"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await post(`runs/${run.id}/cancel`);
                        setToolResult(undefined);
                        return "Workflow cancelled.";
                      })
                    }
                  >
                    Cancel workflow
                  </button>
                )}
              </article>
            ))}
            {toolResult && (
              <details>
                <summary>Latest tool response</summary>
                <pre className="whitespace-pre-wrap break-all">
                  {JSON.stringify(toolResult, null, 2)}
                </pre>
              </details>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
