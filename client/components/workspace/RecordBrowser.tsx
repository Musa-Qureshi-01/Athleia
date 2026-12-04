"use client";
import { useState } from "react";
import { Search } from "lucide-react";
import { State } from "./ConsoleUI";

export interface RecordRow {
  id: string;
  name: string;
  type: string;
  status: string;
}
export function RecordBrowser<T extends RecordRow>({
  rows,
  renderName,
  inspect,
  typeLabel = "Type",
  statusLabel = "State",
  empty = "No records available",
  selectedId,
  onSelect,
  tools,
}: {
  rows: T[];
  renderName?: (row: T) => React.ReactNode;
  inspect: (row: T) => React.ReactNode;
  typeLabel?: string;
  statusLabel?: string;
  empty?: string;
  selectedId?: string | null;
  onSelect?: (row: T) => void;
  tools?: React.ReactNode;
}) {
  const [filter, setFilter] = useState("");
  const [type, setType] = useState("");
  const [selection, setSelection] = useState("");
  const visible = rows.filter(
    (r) =>
      (!type || r.type === type) &&
      [r.name, r.id, r.type, r.status]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );
  const selected =
    visible.find((r) => r.id === (selectedId ?? selection)) ?? visible[0];
  return (
    <>
      <div className="ax-toolbar">
        <label className="ax-field">
          <Search size={16} />
          <input
            aria-label="Filter records"
            placeholder="Filter records…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
        <select
          aria-label={"Filter by " + typeLabel}
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="">
            {typeLabel === "Category"
              ? "All categories"
              : "All " + typeLabel.toLowerCase() + "s"}
          </option>
          {[...new Set(rows.map((r) => r.type))].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {tools}
      </div>
      <div className="ax-split">
        <div>
          <div className="ax-table-wrap">
            <table className="ax-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>{typeLabel}</th>
                  <th>{statusLabel}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} aria-selected={selected?.id === r.id}>
                    <td>
                      <button
                        onClick={() => {
                          setSelection(r.id);
                          onSelect?.(r);
                        }}
                      >
                        {renderName ? renderName(r) : r.name}
                      </button>
                    </td>
                    <td>{r.type}</td>
                    <td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visible.length === 0 && (
            <State title={rows.length ? "No matching records" : empty}>
              {rows.length ? "Try another term or filter." : undefined}
            </State>
          )}
        </div>
        <aside className="ax-panel ax-inspector" aria-label="Record inspector">
          {selected ? (
            inspect(selected)
          ) : (
            <>
              <h2>Record details</h2>
              <p>Select a record to inspect its source and context.</p>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
export function Metadata({ fields }: { fields: [string, React.ReactNode][] }) {
  return (
    <dl className="ax-meta">
      {fields.map(([k, v]) => (
        <div key={k} style={{ display: "contents" }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
