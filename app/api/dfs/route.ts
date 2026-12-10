import { NextResponse } from "next/server";
import { callDataForSeo, DfsError } from "@/lib/dataforseo";

export const dynamic = "force-dynamic";
// Les endpoints "live" de DataForSEO peuvent prendre quelques dizaines de secondes.
export const maxDuration = 60;

export async function POST(req: Request) {
  let body: { endpoint?: string; task?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
  }
  if (!body.endpoint || typeof body.endpoint !== "string") {
    return NextResponse.json({ error: "Paramètre 'endpoint' manquant." }, { status: 400 });
  }
  try {
    const data = await callDataForSeo(body.endpoint, body.task);
    return NextResponse.json(data);
  } catch (e) {
    if (e instanceof DfsError) {
      return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    }
    return NextResponse.json({ error: (e as Error).message ?? "Erreur inconnue" }, { status: 500 });
  }
}
