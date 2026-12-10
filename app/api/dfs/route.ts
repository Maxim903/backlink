import { NextResponse } from "next/server";
import { callDataForSeo, DfsError } from "@/lib/dataforseo";
import { archiveCall, type ArchiveMeta } from "@/lib/archive";

export const dynamic = "force-dynamic";
// Les endpoints "live" de DataForSEO peuvent prendre quelques dizaines de secondes,
// plus quelques secondes d'archivage (bucket + BigQuery).
export const maxDuration = 90;

export async function POST(req: Request) {
  let body: { endpoint?: string; task?: unknown; meta?: ArchiveMeta };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
  }
  if (!body.endpoint || typeof body.endpoint !== "string") {
    return NextResponse.json({ error: "Paramètre 'endpoint' manquant." }, { status: 400 });
  }
  try {
    const { raw, ...data } = await callDataForSeo(body.endpoint, body.task);
    const archive = await archiveCall(body.endpoint, body.task ?? null, raw, body.meta ?? {});
    return NextResponse.json({ ...data, archive });
  } catch (e) {
    if (e instanceof DfsError) {
      return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    }
    return NextResponse.json({ error: (e as Error).message ?? "Erreur inconnue" }, { status: 500 });
  }
}
