// Lecture gratuite d'une page par le serveur de la console (étape Contacts).
// Répond au format d'un item DataForSEO content_parsing (page_as_markdown) pour que
// l'extraction de contacts soit la même quel que soit le mode de lecture.
import { NextResponse, type NextRequest } from "next/server";
import { fetchPage, PageError } from "@/lib/fetchPage";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const url = typeof body?.url === "string" ? body.url : "";
  if (!url) return NextResponse.json({ error: "url manquante" }, { status: 400 });
  try {
    const p = await fetchPage(url);
    return NextResponse.json({
      item: { type: "direct", url: p.url, status_code: p.status, title: p.title, page_content: null, page_as_markdown: p.text },
    });
  } catch (e) {
    const err = e instanceof PageError ? e : new PageError((e as Error).message, "network");
    return NextResponse.json({ error: err.message, code: err.code, status: err.status ?? null }, { status: 422 });
  }
}
