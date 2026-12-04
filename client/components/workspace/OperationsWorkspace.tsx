"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { consoleRequest, message } from "@/lib/api";
import { useConsole } from "./ConsoleContext";
import { PageTitle, State } from "./ConsoleUI";

type Asset = { id: string; site_key: string; asset_key: string };
type Source = {
  document_id: string;
  version_id: string;
  chunk_id: string;
  document_name: string;
  page: number;
  section_path: string;
};
type Event = {
  id: string;
  kind: string;
  note: string;
  occurred_at: string;
  chunk_id: string | null;
};
type Profile = Asset & { sources: Source[]; timeline: Event[] };
type Channel = {
  id: string;
  asset_id: string;
  sensor_key: string;
  unit: string;
};
type Origin = "simulated" | "historical" | "live";
type Observation = { id: string; observed_at: string; value: number };
type Analysis = {
  id: string;
  assessment: string;
  origin: Origin;
  sample_count: number;
  model_version: string;
  created_at: string;
  change: number;
  score: number | null;
  first_observation: string;
  last_observation: string;
  observation_ids: string[] | null;
  trend_per_hour: number | null;
};
type Requirement = {
  id: string;
  requirement_key: string;
  revision: string;
  title: string;
  checklist: string;
  kind: string;
  source_reference: string;
};
type Assessment = {
  id: string;
  requirement_id: string;
  gap: string;
  risk: string;
  review_revision: number | null;
  outcome: string | null;
  review_note: string | null;
} & Partial<Source>;

function useRecords<T>(path: string | null, refresh: number) {
  const [result, setResult] = useState<{
    path: string;
    data?: T;
    error?: string;
  }>();
  useEffect(() => {
    if (!path) return;
    const abort = new AbortController();
    consoleRequest<T>(path, { signal: abort.signal })
      .then((data) => {
        if (!abort.signal.aborted) setResult({ path, data });
      })
      .catch((error) => {
        if (!abort.signal.aborted) setResult({ path, error: message(error) });
      });
    return () => abort.abort();
  }, [path, refresh]);
  return result?.path === path ? result : undefined;
}

function LoadState({ result }: { result?: { error?: string } }) {
  if (!result) return <p role="status">Loading records…</p>;
  if (result.error)
    return <State title="Could not load records">{result.error}</State>;
  return null;
}

function ActionForm({
  title,
  button,
  path,
  values,
  onSaved,
  children,
}: {
  title: string;
  button: string;
  path: string;
  values: (fields: FormData, key: string) => unknown;
  onSaved: () => void;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [attempt, setAttempt] = useState<{ payload: string; key: string }>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const payload = JSON.stringify([...fields.entries()]);
    const key =
      attempt?.payload === payload ? attempt.key : crypto.randomUUID();
    setAttempt({ payload, key });
    setBusy(true);
    setStatus("");
    try {
      const body = values(fields, key);
      await consoleRequest(path, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setStatus("Saved.");
      setAttempt(undefined);
      onSaved();
    } catch (error) {
      setStatus(message(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="ax-panel">
      <summary>{title}</summary>
      <form className="ax-form" onSubmit={submit}>
        <fieldset disabled={busy} className="ax-form">
          {children}
          <button className="ax-btn primary">
            {busy ? "Saving…" : button}
          </button>
        </fieldset>
        {status && <p role="status">{status}</p>}
      </form>
    </details>
  );
}

function SourceLink({ source }: { source: Partial<Source> }) {
  if (!source.document_id || !source.version_id) return null;
  return (
    <Link
      href={
        "/workspace/documents?doc=" +
        source.document_id +
        "&version=" +
        source.version_id
      }
    >
      {source.document_name ?? "Open source"}
      {source.page ? " · p. " + source.page : ""}
    </Link>
  );
}

function SeriesChart({ data, unit }: { data: Observation[]; unit: string }) {
  if (!data.length) return <p>No measurements for this data origin.</p>;
  const height = 160;
  const width = 420;
  const values = data.map((entry) => entry.value);
  const first = Date.parse(data[0].observed_at);
  const last = Date.parse(data[data.length - 1].observed_at);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const points = data.map((entry) => ({
    x:
      12 +
      ((Date.parse(entry.observed_at) - first) / (last - first || 1)) *
        (width - 24),
    y: height - 12 - ((entry.value - low) / (high - low || 1)) * (height - 24),
  }));
  return (
    <figure>
      <svg
        className="ax-operations-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Time series of ${data.length} observations, from ${low} to ${high} ${unit}`}
      >
        <polyline
          points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        {points.length === 1 && (
          <circle cx={points[0].x} cy={points[0].y} r="4" fill="currentColor" />
        )}
      </svg>
      <figcaption>
        {new Date(first).toLocaleString()} – {new Date(last).toLocaleString()} ·{" "}
        {low}–{high} {unit}
      </figcaption>
    </figure>
  );
}

function ChannelPanel({
  channel,
  maintenance,
  revision,
  reload,
  canWrite,
}: {
  channel: Channel;
  maintenance: boolean;
  revision: number;
  reload: () => void;
  canWrite: boolean;
}) {
  const [origin, setOrigin] = useState<Origin>("live");
  const { identity } = useConsole();
  const canCreateIssue = identity.permissions.includes("documents.upload");
  const base = "telemetry/channels/" + channel.id + "/observations";
  const observations = useRecords<Observation[]>(
    base + "?origin=" + origin,
    revision,
  );
  const assessments = useRecords<Analysis[]>(
    maintenance ? "maintenance/assessments?channel=" + channel.id : null,
    revision,
  );
  return (
    <>
      <section className="ax-panel ax-form">
        <h2>
          {channel.sensor_key} · {channel.unit}
        </h2>
        <label>
          Data origin
          <select
            value={origin}
            onChange={(e) => setOrigin(e.target.value as Origin)}
          >
            <option value="live">Live measurements</option>
            <option value="historical">Historical measurements</option>
            <option value="simulated">Simulated measurements</option>
          </select>
        </label>
        <LoadState result={observations} />
        {observations?.data && (
          <SeriesChart data={observations.data} unit={channel.unit} />
        )}
      </section>
      {canWrite && (
        <ActionForm
          title="Import observations"
          button="Import batch"
          path={base}
          onSaved={reload}
          values={(fields) => ({
            events: JSON.parse(String(fields.get("events"))),
          })}
        >
          <label>
            Observation batch (JSON array)
            <textarea
              name="events"
              required
              rows={5}
              placeholder='[{"source_event_key":"reader-001","origin":"historical","observed_at":"2025-01-01T00:00:00Z","value":12.5}]'
            />
          </label>
          <p>
            Use the channel unit, timezone-qualified timestamps, and a stable
            event key from the source. Up to 100 observations per batch.
          </p>
        </ActionForm>
      )}
      {maintenance && (
        <section className="ax-panel ax-form">
          <h2>Advisory anomaly assessments</h2>
          <p>
            Flags compare the latest sample with its recent baseline. A flag
            calls for a review of the measurement and operating context.
            Remaining useful life is unavailable.
          </p>
          {canWrite && (
            <ActionForm
              title="Check latest observation"
              button="Run check"
              path="maintenance/assessments"
              onSaved={reload}
              values={(_, key) => ({
                request_id: key,
                channel_id: channel.id,
                origin,
              })}
            >
              <p>
                Selected source · {origin}. This check requires at least 13
                observations.
              </p>
            </ActionForm>
          )}
          <LoadState result={assessments} />
          {assessments?.data
            ?.filter((item) => item.origin === origin)
            .map((item) => (
              <article key={item.id}>
                <h3>{item.assessment.replaceAll("_", " ")}</h3>
                <p>
                  {item.sample_count} measurements · {item.model_version} ·{" "}
                  {new Date(item.created_at).toLocaleString()}
                </p>
                <p>
                  Change from median {item.change.toPrecision(4)} {channel.unit}{" "}
                  ·{" "}
                  {item.score === null
                    ? "Baseline variability unavailable"
                    : `Deviation score ${item.score.toPrecision(3)}`}
                </p>
                {item.trend_per_hour !== null && (
                  <p>
                    Estimated trend {item.trend_per_hour.toPrecision(3)}{" "}
                    {channel.unit}/hour in this sample window.
                  </p>
                )}
                {canCreateIssue && item.assessment === "anomaly" && (
                  <Link
                    className="ax-text-link"
                    href={`/workspace/issues?maintenance=${item.id}&asset=${channel.asset_id}`}
                  >
                    Draft issue from this anomaly
                  </Link>
                )}
                <details>
                  <summary>Observation references</summary>
                  <ul>
                    {(
                      item.observation_ids ?? [
                        item.first_observation,
                        item.last_observation,
                      ]
                    ).map((id) => (
                      <li key={id}>{id}</li>
                    ))}
                  </ul>
                </details>
              </article>
            ))}
        </section>
      )}
    </>
  );
}

export function AssetWorkspace({ maintenance }: { maintenance: boolean }) {
  const { identity } = useConsole();
  const [revision, setRevision] = useState(0);
  const [asset, setAsset] = useState("");
  const [selection, setSelection] = useState("");
  const reload = () => setRevision((value) => value + 1);
  const canWrite = identity.permissions.includes("operations.write");
  const assets = useRecords<Asset[]>("maintenance/assets", revision);
  const profile = useRecords<Profile>(
    asset ? "maintenance/assets/" + asset : null,
    revision,
  );
  const channels = useRecords<Channel[]>(
    asset ? "telemetry/channels?asset=" + asset : null,
    revision,
  );
  const channel = channels?.data?.find((entry) => entry.id === selection);
  return (
    <div className="ax-page">
      <PageTitle
        title={maintenance ? "Asset Intelligence & Maintenance" : "Telemetry"}
        description={
          maintenance
            ? "Review canonical equipment, source references and maintenance history."
            : "Inspect measurements by asset, sensor and data origin."
        }
      />
      <div className="ax-split">
        <div className="ax-stack">
          <section className="ax-panel ax-form">
            <h2>Asset catalog</h2>
            <LoadState result={assets} />
            {assets?.data?.length ? (
              <label>
                Equipment
                <select
                  value={asset}
                  onChange={(e) => {
                    setAsset(e.target.value);
                    setSelection("");
                  }}
                >
                  <option value="">Select equipment</option>
                  {assets.data.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.site_key} / {item.asset_key}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              assets?.data && (
                <p>
                  No assets with visible reviewed evidence.{" "}
                  <Link href="/workspace/knowledge">
                    Review identifiers in Knowledge Explorer
                  </Link>
                  .
                </p>
              )
            )}
          </section>
          {asset && (
            <>
              <section className="ax-panel ax-form">
                <h2>Sensor channels</h2>
                <LoadState result={channels} />
                <label>
                  Channel
                  <select
                    value={selection}
                    onChange={(e) => setSelection(e.target.value)}
                  >
                    <option value="">Select a channel</option>
                    {channels?.data?.map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.sensor_key} ({item.unit})
                      </option>
                    ))}
                  </select>
                </label>
              </section>
              {canWrite && (
                <ActionForm
                  key={asset}
                  title="Add sensor channel"
                  button="Save channel"
                  path="telemetry/channels"
                  onSaved={reload}
                  values={(fields) => ({
                    asset_id: asset,
                    sensor_key: fields.get("sensor_key"),
                    unit: fields.get("unit"),
                  })}
                >
                  <label>
                    Sensor key
                    <input name="sensor_key" required maxLength={100} />
                  </label>
                  <label>
                    Unit
                    <input name="unit" required maxLength={32} />
                  </label>
                </ActionForm>
              )}
              {channel && (
                <ChannelPanel
                  key={channel.id}
                  channel={channel}
                  maintenance={maintenance}
                  revision={revision}
                  reload={reload}
                  canWrite={canWrite}
                />
              )}
            </>
          )}
        </div>
        {asset && (
          <aside className="ax-stack">
            <section className="ax-panel">
              <h2>Asset profile</h2>
              <LoadState result={profile} />
              {profile?.data && (
                <>
                  <p>
                    {profile.data.site_key} / {profile.data.asset_key}
                  </p>
                  {identity.permissions.includes("documents.upload") && (
                    <Link
                      className="ax-text-link"
                      href={`/workspace/issues?asset=${profile.data.id}`}
                    >
                      Draft issue for this asset
                    </Link>
                  )}
                  <h3>Source documents</h3>
                  <ul>
                    {profile.data.sources.map((source) => (
                      <li key={source.chunk_id}>
                        <SourceLink source={source} />
                      </li>
                    ))}
                  </ul>
                  <Link href="/workspace/knowledge">
                    Explore relationships in Knowledge Explorer
                  </Link>
                  {identity.applications?.includes("assistant") &&
                    identity.permissions.includes("query.run") && (
                      <p>
                        <Link
                          href={
                            "/workspace/assistant?q=" +
                            encodeURIComponent(
                              "Summarize the documented maintenance history and uncertainties for equipment " +
                                profile.data.asset_key +
                                " at " +
                                profile.data.site_key,
                            )
                          }
                        >
                          Ask Axios about the source history
                        </Link>
                      </p>
                    )}
                </>
              )}
            </section>
            {maintenance && (
              <section className="ax-panel">
                <h2>Maintenance timeline</h2>
                {profile?.data?.timeline.length === 0 && (
                  <p>No maintenance events recorded.</p>
                )}
                {profile?.data?.timeline.map((entry) => (
                  <article key={entry.id}>
                    <h3>
                      {entry.kind} ·{" "}
                      {new Date(entry.occurred_at).toLocaleString()}
                    </h3>
                    <p>{entry.note}</p>
                    {entry.chunk_id && (
                      <small>Source passage {entry.chunk_id}</small>
                    )}
                  </article>
                ))}
              </section>
            )}
            {maintenance && canWrite && (
              <ActionForm
                key={asset}
                title="Record maintenance event"
                button="Save event"
                path={`maintenance/assets/${asset}/events`}
                onSaved={reload}
                values={(fields, key) => ({
                  request_id: key,
                  kind: fields.get("kind"),
                  note: fields.get("note"),
                  occurred_at: new Date(
                    String(fields.get("occurred_at")),
                  ).toISOString(),
                  chunk_id: fields.get("chunk_id") || null,
                })}
              >
                <label>
                  Event type
                  <select name="kind">
                    <option value="inspection">Inspection</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="failure">Failure</option>
                  </select>
                </label>
                <label>
                  Occurred at
                  <input required name="occurred_at" type="datetime-local" />
                </label>
                <label>
                  Notes
                  <textarea required name="note" maxLength={2400} />
                </label>
                <label>
                  Source passage UUID (optional)
                  <input name="chunk_id" />
                </label>
              </ActionForm>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

export function ComplianceWorkspace() {
  const { identity } = useConsole();
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState("");
  const [reportError, setReportError] = useState("");
  const sync = () => setRevision((value) => value + 1);
  const review = identity.permissions.includes("operations.review");
  const write = identity.permissions.includes("operations.write");
  const requirements = useRecords<Requirement[]>(
    "compliance/requirements",
    revision,
  );
  const assessments = useRecords<Assessment[]>(
    "compliance/assessments",
    revision,
  );
  const requirement = requirements?.data?.find((item) => item.id === selected);
  const rows = assessments?.data?.filter(
    (item) => item.requirement_id === selected,
  );
  async function downloadReport(id: string) {
    setReportError("");
    try {
      const report = await consoleRequest(
        "compliance/assessments/" + id + "/report",
      );
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(report, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "compliance-assessment-" + id + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setReportError(message(error));
    }
  }
  return (
    <div className="ax-page">
      <PageTitle description="Map requirements to evidence and record human review decisions." />
      <p className="ax-caption">
        Assessments support review and audit preparation. Review decisions are
        advisory and carry no certification.
      </p>
      <div className="ax-split">
        <div className="ax-stack">
          <section className="ax-panel ax-form">
            <h2>Requirements</h2>
            <LoadState result={requirements} />
            {requirements?.data?.length === 0 && (
              <p>No requirements published.</p>
            )}
            {requirements?.data?.length ? (
              <label>
                Requirement and revision
                <select
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  <option value="">Select a requirement</option>
                  {requirements.data.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.requirement_key} · {row.revision} · {row.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {requirement && (
              <article>
                <h3>{requirement.title}</h3>
                <p>
                  {requirement.kind} · {requirement.source_reference}
                </p>
                <h4>Audit checklist</h4>
                <p className="ax-operations-checklist">
                  {requirement.checklist}
                </p>
              </article>
            )}
          </section>
          {review && (
            <ActionForm
              title="Publish requirement revision"
              button="Publish revision"
              path="compliance/requirements"
              onSaved={sync}
              values={(fields) => Object.fromEntries(fields)}
            >
              <label>
                Requirement key
                <input name="requirement_key" required maxLength={100} />
              </label>
              <label>
                Revision
                <input name="revision" required maxLength={60} />
              </label>
              <label>
                Title
                <input name="title" required maxLength={160} />
              </label>
              <label>
                Type
                <select name="kind">
                  <option value="regulatory">Regulatory</option>
                  <option value="policy">Policy</option>
                  <option value="procedure">Procedure</option>
                  <option value="control">Control</option>
                </select>
              </label>
              <label>
                Source reference
                <input name="source_reference" required maxLength={300} />
              </label>
              <label>
                Checklist
                <textarea name="checklist" required maxLength={4000} />
              </label>
            </ActionForm>
          )}
        </div>
        {requirement && (
          <div className="ax-stack">
            {write && (
              <ActionForm
                key={selected}
                title="Open assessment"
                button="Save assessment"
                path="compliance/assessments"
                onSaved={sync}
                values={(fields, key) => ({
                  request_id: key,
                  requirement_id: selected,
                  risk: fields.get("risk"),
                  asset_id: fields.get("asset_id") || null,
                  chunk_id: fields.get("chunk_id") || null,
                })}
              >
                <label>
                  Source passage UUID (optional)
                  <input name="chunk_id" />
                </label>
                <label>
                  Canonical asset UUID (optional)
                  <input name="asset_id" />
                </label>
                <label>
                  Reviewer risk classification
                  <select name="risk">
                    <option>unclassified</option>
                    <option>low</option>
                    <option>medium</option>
                    <option>high</option>
                  </select>
                </label>
              </ActionForm>
            )}
            <section className="ax-panel ax-form">
              <h2>Assessment review queue</h2>
              {reportError && <p role="alert">{reportError}</p>}
              <LoadState result={assessments} />
              {rows?.length === 0 && <p>No assessments for this revision.</p>}
              {rows?.map((row) => (
                <article key={row.id} className="ax-panel">
                  <h3>
                    {row.gap === "evidence_missing"
                      ? "Evidence missing"
                      : "Evidence submitted"}
                  </h3>
                  <p>
                    {row.risk} risk ·{" "}
                    {row.outcome?.replaceAll("_", " ") ?? "Awaiting review"}
                  </p>
                  <SourceLink source={row} />
                  {identity.permissions.includes("documents.upload") && (
                    <Link
                      className="ax-text-link"
                      href={`/workspace/issues?compliance=${row.id}`}
                    >
                      Draft issue from this assessment
                    </Link>
                  )}
                  <button
                    type="button"
                    className="ax-btn"
                    onClick={() => void downloadReport(row.id)}
                  >
                    Download assessment report
                  </button>
                  {row.review_note && <p>{row.review_note}</p>}
                  {review && (
                    <ActionForm
                      key={row.review_revision}
                      title="Record review"
                      button="Save review"
                      path={`compliance/assessments/${row.id}/reviews`}
                      onSaved={sync}
                      values={(fields) => ({
                        expected_revision: row.review_revision ?? 0,
                        outcome: fields.get("outcome"),
                        note: fields.get("note"),
                      })}
                    >
                      <label>
                        Decision
                        <select name="outcome">
                          <option value="rejected">Reject assessment</option>
                          {row.gap !== "evidence_missing" && (
                            <option value="accepted">Accept evidence</option>
                          )}
                          <option value="remediation_required">
                            Request remediation
                          </option>
                          {row.outcome === "remediation_required" && (
                            <option value="remediated">
                              Record remediation
                            </option>
                          )}
                        </select>
                      </label>
                      <label>
                        Reviewer notes
                        <textarea name="note" required maxLength={2000} />
                      </label>
                    </ActionForm>
                  )}
                </article>
              ))}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
