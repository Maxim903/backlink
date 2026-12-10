"use client";

import { useMemo, useState } from "react";
import { downloadCsv } from "@/lib/client";

export interface Column<T> {
  key: string;
  label: string;
  value?: (row: T) => unknown;
  render?: (row: T) => React.ReactNode;
  numeric?: boolean;
}

interface TableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  exportName?: string;
  pageSize?: number;
  selected?: Set<string>;
  onToggle?: (key: string, on: boolean) => void;
  onToggleAll?: (keys: string[], on: boolean) => void;
  rowClass?: (row: T) => string | undefined;
  empty?: string;
}

export function DataTable<T>({
  rows, columns, rowKey, exportName, pageSize = 50, selected, onToggle, onToggleAll, rowClass, empty,
}: TableProps<T>) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");

  const getVal = (row: T, c: Column<T>) => (c.value ? c.value(row) : (row as any)[c.key]);

  const filtered = useMemo(() => {
    let r = rows;
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      r = r.filter((row) =>
        columns.some((c) => String(getVal(row, c) ?? "").toLowerCase().includes(needle)),
      );
    }
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col) {
        r = [...r].sort((a, b) => {
          const va = getVal(a, col), vb = getVal(b, col);
          if (va == null && vb == null) return 0;
          if (va == null) return 1;
          if (vb == null) return -1;
          if (typeof va === "number" && typeof vb === "number") return (va - vb) * sort.dir;
          return String(va).localeCompare(String(vb), "fr") * sort.dir;
        });
      }
    }
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, columns, sort, q]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const p = Math.min(page, pages - 1);
  const visible = filtered.slice(p * pageSize, (p + 1) * pageSize);
  const visibleKeys = visible.map(rowKey);
  const allVisibleOn = !!selected && visibleKeys.length > 0 && visibleKeys.every((k) => selected.has(k));

  const exportCsv = () => {
    const data = filtered.map((row) =>
      Object.fromEntries(columns.map((c) => [c.label, getVal(row, c)])),
    );
    downloadCsv(`${exportName}.csv`, data);
  };

  if (!rows.length) return <p className="muted empty">{empty ?? "Aucune donnée pour l'instant."}</p>;

  return (
    <div className="table-wrap">
      <div className="table-tools">
        <input
          className="search"
          placeholder="Filtrer…"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(0); }}
        />
        <span className="muted">{filtered.length.toLocaleString("fr-FR")} ligne{filtered.length > 1 ? "s" : ""}</span>
        {exportName && (
          <button className="btn ghost sm" onClick={exportCsv}>Exporter CSV</button>
        )}
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {selected && (
                <th className="check">
                  <input
                    type="checkbox"
                    checked={allVisibleOn}
                    onChange={(e) => onToggleAll?.(visibleKeys, e.target.checked)}
                    aria-label="Tout sélectionner sur la page"
                  />
                </th>
              )}
              {columns.map((c) => (
                <th
                  key={c.key}
                  className={c.numeric ? "num" : undefined}
                  onClick={() =>
                    setSort((s) =>
                      s?.key === c.key ? { key: c.key, dir: s.dir === 1 ? -1 : 1 } : { key: c.key, dir: c.numeric ? -1 : 1 },
                    )
                  }
                >
                  {c.label}
                  {sort?.key === c.key ? (sort.dir === 1 ? " ▲" : " ▼") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const k = rowKey(row);
              return (
                <tr key={k} className={rowClass?.(row)}>
                  {selected && (
                    <td className="check">
                      <input
                        type="checkbox"
                        checked={selected.has(k)}
                        onChange={(e) => onToggle?.(k, e.target.checked)}
                        aria-label={`Sélectionner ${k}`}
                      />
                    </td>
                  )}
                  {columns.map((c) => (
                    <td key={c.key} className={c.numeric ? "num" : undefined}>
                      {c.render ? c.render(row) : String(getVal(row, c) ?? "–")}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="pager">
          <button className="btn ghost sm" disabled={p === 0} onClick={() => setPage(p - 1)}>←</button>
          <span className="muted">Page {p + 1} / {pages}</span>
          <button className="btn ghost sm" disabled={p >= pages - 1} onClick={() => setPage(p + 1)}>→</button>
        </div>
      )}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export function StepHeader({ n, title, endpoint, children }: { n: number; title: string; endpoint?: string; children?: React.ReactNode }) {
  return (
    <header className="step-header">
      <div className="step-kicker">Étape {n}</div>
      <h1>{title}</h1>
      {endpoint && <code className="endpoint">{endpoint}</code>}
      {children && <div className="step-intro">{children}</div>}
    </header>
  );
}

export function Progress({ done, total, label }: { done: number; total: number; label?: string }) {
  if (!total) return null;
  return (
    <div className="progress" role="status">
      <div className="progress-bar"><div style={{ width: `${(done / total) * 100}%` }} /></div>
      <span className="muted">{label} {done}/{total}</span>
    </div>
  );
}

export function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="error-box">{error}</div>;
}
