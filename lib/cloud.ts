// Côté navigateur : sauvegarde des projets dans le bucket via /api/projects (JSON compressé gzip).

export interface SavedProject {
  id: string; niche: string; locationCode: number | null; languageCode: string | null;
  keywords: number; domains: number; backlinks: number; opportunities: number; spent: number;
  createdAt: string | null; updatedAt: string; savedAt: string; size: number;
}
export interface RunSummary {
  id: string; niche: string | null; locationCode: number | null; languageCode: string | null;
  firstAt: string; lastAt: string; calls: number; cost: number; endpoints: string[];
}
export interface RemoteList {
  enabled: boolean;
  saved: SavedProject[];
  runs: RunSummary[];
  errors?: { saved?: string; runs?: string };
  error?: string;
}

async function gzip(text: string): Promise<Blob> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

async function gunzip(buf: ArrayBuffer): Promise<string> {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

async function errorOf(res: Response) {
  const j = await res.json().catch(() => null);
  return new Error(j?.error ?? `HTTP ${res.status}`);
}

export async function listRemote(): Promise<RemoteList> {
  const res = await fetch("/api/projects", { cache: "no-store" });
  const j = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) return { enabled: j.enabled ?? true, saved: [], runs: [], error: j.error ?? `HTTP ${res.status}` };
  return j;
}

export async function uploadProject(id: string, json: string, meta: Record<string, unknown>) {
  const res = await fetch(`/api/projects?id=${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream", "X-Project-Meta": encodeURIComponent(JSON.stringify(meta)) },
    body: await gzip(json),
  });
  if (!res.ok) throw await errorOf(res);
  return (await res.json()) as { savedAt: string; size: number };
}

export async function downloadProject<T>(id: string, source: "cloud" | "bigquery" = "cloud"): Promise<T> {
  const q = new URLSearchParams({ id });
  if (source === "bigquery") q.set("source", "bigquery");
  const res = await fetch(`/api/projects?${q}`, { cache: "no-store" });
  if (!res.ok) throw await errorOf(res);
  return JSON.parse(await gunzip(await res.arrayBuffer())) as T;
}

/** Empreinte rapide d'une chaîne (FNV-1a), pour ne pas renvoyer un projet inchangé. */
export function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `${s.length}:${(h >>> 0).toString(36)}`;
}
