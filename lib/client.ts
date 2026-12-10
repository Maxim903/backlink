// Utilitaires côté navigateur : appel du proxy /api/dfs, normalisation, CSV.

export interface ArchiveReport {
  status: "ok" | "partial" | "error" | "disabled";
  rawUri?: string;
  tables?: { table: string; rows: number; state: string; error?: string }[];
  error?: string;
}

export interface DfsResponse<T = any> {
  cost: number;
  result: T[] | null;
  archive?: ArchiveReport;
}

export async function dfs<T = any>(
  endpoint: string,
  task?: unknown,
  meta?: { runId?: string; niche?: string },
): Promise<DfsResponse<T>> {
  const res = await fetch("/api/dfs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint, task, meta }),
  });
  const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok || json.error) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

/** "https://www.Exemple.fr/page" -> "exemple.fr" (format attendu par l'API Backlinks). */
export function normalizeDomain(input: string): string {
  let d = input.trim().toLowerCase();
  d = d.replace(/^[a-z]+:\/\//, "");
  d = d.split(/[/?#]/)[0];
  d = d.replace(/^www\./, "");
  d = d.replace(/:\d+$/, "");
  return d;
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function parseList(text: string): string[] {
  return text
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function toCsv(rows: Record<string, unknown>[], columns?: string[]): string {
  if (!rows.length) return "";
  const cols = columns ?? Object.keys(rows[0]);
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(";"), ...rows.map((r) => cols.map((c) => esc(r[c])).join(";"))].join("\n");
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[], columns?: string[]) {
  const blob = new Blob(["﻿" + toCsv(rows, columns)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const fmt = {
  int: (n: unknown) => (typeof n === "number" ? Math.round(n).toLocaleString("fr-FR") : "–"),
  dec: (n: unknown, d = 1) =>
    typeof n === "number" ? n.toLocaleString("fr-FR", { maximumFractionDigits: d }) : "–",
  usd: (n: unknown) =>
    typeof n === "number" ? `$${n.toLocaleString("fr-FR", { maximumFractionDigits: 4 })}` : "–",
  date: (s: unknown) => (typeof s === "string" && s ? s.slice(0, 10) : "–"),
};
