import { NextResponse } from "next/server";
import { gzipSync } from "node:zlib";
import { archiveEnabled } from "@/lib/gcp";
import { isValidId, listRuns, listSavedProjects, loadProject, rebuildFromBigQuery, saveProject } from "@/lib/projects";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const disabled = () =>
  NextResponse.json({ enabled: false, error: "Sauvegarde cloud désactivée (GCP_SERVICE_ACCOUNT_KEY absente)." }, { status: 503 });

/**
 * GET                        -> { enabled, saved: projets sauvegardés, runs: runs BigQuery, errors }
 * GET ?id=X                  -> projet sauvegardé (JSON gzip)
 * GET ?id=X&source=bigquery  -> projet reconstitué depuis BigQuery (JSON gzip)
 */
export async function GET(req: Request) {
  if (!archiveEnabled()) return disabled();
  const url = new URL(req.url);
  const id = url.searchParams.get("id");

  if (!id) {
    const [saved, runs] = await Promise.allSettled([listSavedProjects(), listRuns()]);
    return NextResponse.json({
      enabled: true,
      saved: saved.status === "fulfilled" ? saved.value : [],
      runs: runs.status === "fulfilled" ? runs.value : [],
      errors: {
        saved: saved.status === "rejected" ? (saved.reason as Error).message : undefined,
        runs: runs.status === "rejected" ? (runs.reason as Error).message : undefined,
      },
    });
  }

  if (!isValidId(id)) return NextResponse.json({ error: "Identifiant de projet invalide." }, { status: 400 });
  try {
    let gz: Buffer | null;
    if (url.searchParams.get("source") === "bigquery") {
      const state = await rebuildFromBigQuery(id);
      gz = state ? gzipSync(JSON.stringify(state)) : null;
    } else {
      gz = await loadProject(id);
    }
    if (!gz) return NextResponse.json({ error: "Projet introuvable." }, { status: 404 });
    return new Response(new Uint8Array(gz), {
      headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" },
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** PUT ?id=X — corps : état du projet en JSON gzip ; en-tête X-Project-Meta : résumé (JSON encodé URI). */
export async function PUT(req: Request) {
  if (!archiveEnabled()) return disabled();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!isValidId(id)) return NextResponse.json({ error: "Identifiant de projet invalide." }, { status: 400 });
  try {
    const gz = Buffer.from(await req.arrayBuffer());
    if (gz.length < 2 || gz[0] !== 0x1f || gz[1] !== 0x8b) {
      return NextResponse.json({ error: "Le corps doit être du JSON compressé (gzip)." }, { status: 400 });
    }
    let meta: Record<string, string> = {};
    try {
      const raw = JSON.parse(decodeURIComponent(req.headers.get("x-project-meta") ?? "%7B%7D"));
      meta = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v == null ? "" : String(v)]));
    } catch { /* résumé facultatif */ }
    const uri = await saveProject(id, gz, meta);
    return NextResponse.json({ ok: true, uri, savedAt: new Date().toISOString(), size: gz.length });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
