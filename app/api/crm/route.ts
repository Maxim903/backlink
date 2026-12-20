import { NextResponse } from "next/server";
import { archiveEnabled, downloadWithGeneration, GenerationConflict, uploadIfGeneration } from "@/lib/gcp";

export const dynamic = "force-dynamic";

const OBJECT = "crm/crm.json.gz";

/** GET : CRM (JSON gzip) + en-tête X-Generation ; 404 si encore vide ; 503 si le bucket n'est pas configuré. */
export async function GET() {
  if (!archiveEnabled()) return NextResponse.json({ error: "Sauvegarde cloud désactivée (GCP_SERVICE_ACCOUNT_KEY absente)." }, { status: 503 });
  try {
    const r = await downloadWithGeneration(OBJECT);
    if (!r) return NextResponse.json({ error: "CRM vide." }, { status: 404, headers: { "X-Generation": "0" } });
    return new Response(new Uint8Array(r.body), {
      headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "X-Generation": r.generation },
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** PUT : corps = CRM en JSON gzip ; en-tête X-Generation = version lue (0 si nouveau). 409 en cas de conflit. */
export async function PUT(req: Request) {
  if (!archiveEnabled()) return NextResponse.json({ error: "Sauvegarde cloud désactivée." }, { status: 503 });
  const generation = req.headers.get("x-generation") ?? "0";
  if (!/^\d+$/.test(generation)) return NextResponse.json({ error: "X-Generation invalide." }, { status: 400 });
  const gz = Buffer.from(await req.arrayBuffer());
  if (gz.length < 2 || gz[0] !== 0x1f || gz[1] !== 0x8b) return NextResponse.json({ error: "Corps gzip attendu." }, { status: 400 });
  try {
    const next = await uploadIfGeneration(OBJECT, gz, "application/gzip", generation);
    return NextResponse.json({ ok: true, generation: next, savedAt: new Date().toISOString() });
  } catch (e) {
    if (e instanceof GenerationConflict) return NextResponse.json({ error: e.message, conflict: true }, { status: 409 });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
