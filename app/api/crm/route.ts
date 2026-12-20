import { NextResponse } from "next/server";
import { archiveEnabled, downloadWithGeneration, GenerationConflict, uploadIfGeneration } from "@/lib/gcp";
import { isValidId } from "@/lib/projects";

export const dynamic = "force-dynamic";

// Le CRM est rangé par projet :
//   crm/shared.json.gz            réglages et modèles d'emails (communs à tous les projets)
//   crm/projects/<run_id>.json.gz prospects, historique, offres, commandes du projet
//   crm/crm.json.gz               ancien CRM unique (lecture seule, pour la migration)
function objectOf(doc: string | null): string | null {
  if (doc === "shared") return "crm/shared.json.gz";
  if (doc === "legacy") return "crm/crm.json.gz";
  if (doc?.startsWith("project:") && isValidId(doc.slice(8))) return `crm/projects/${doc.slice(8)}.json.gz`;
  return null;
}

/** GET ?doc=… : document (JSON gzip) + en-tête X-Generation ; 404 s'il n'existe pas ; 503 si le bucket n'est pas configuré. */
export async function GET(req: Request) {
  if (!archiveEnabled()) return NextResponse.json({ error: "Sauvegarde cloud désactivée (GCP_SERVICE_ACCOUNT_KEY absente)." }, { status: 503 });
  const object = objectOf(new URL(req.url).searchParams.get("doc"));
  if (!object) return NextResponse.json({ error: "Paramètre doc invalide." }, { status: 400 });
  try {
    const r = await downloadWithGeneration(object);
    if (!r) return NextResponse.json({ error: "Document vide." }, { status: 404, headers: { "X-Generation": "0" } });
    return new Response(new Uint8Array(r.body), {
      headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "X-Generation": r.generation },
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** PUT ?doc=… : corps = JSON gzip ; en-tête X-Generation = version lue (0 si nouveau). 409 en cas de conflit. */
export async function PUT(req: Request) {
  if (!archiveEnabled()) return NextResponse.json({ error: "Sauvegarde cloud désactivée." }, { status: 503 });
  const doc = new URL(req.url).searchParams.get("doc");
  const object = doc === "legacy" ? null : objectOf(doc);
  if (!object) return NextResponse.json({ error: "Paramètre doc invalide." }, { status: 400 });
  const generation = req.headers.get("x-generation") ?? "0";
  if (!/^\d+$/.test(generation)) return NextResponse.json({ error: "X-Generation invalide." }, { status: 400 });
  const gz = Buffer.from(await req.arrayBuffer());
  if (gz.length < 2 || gz[0] !== 0x1f || gz[1] !== 0x8b) return NextResponse.json({ error: "Corps gzip attendu." }, { status: 400 });
  try {
    const next = await uploadIfGeneration(object, gz, "application/gzip", generation);
    return NextResponse.json({ ok: true, generation: next, savedAt: new Date().toISOString() });
  } catch (e) {
    if (e instanceof GenerationConflict) return NextResponse.json({ error: e.message, conflict: true }, { status: 409 });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
