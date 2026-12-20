import { NextResponse } from "next/server";
import { site } from "@/data/site";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Receives the order form and forwards it to the console (CONSOLE_URL/api/inbox, authenticated by INBOX_SECRET).
// The console stores the request, sends the emails and handles the quote and the Stripe payment link.
// Light spam protection: a hidden field that people leave empty, and a minimum time spent on the form.

const unavailable = `Online orders are temporarily unavailable. Please email us at ${site.email}.`;

export async function POST(req: Request) {
  const consoleUrl = (process.env.CONSOLE_URL || "").replace(/\/$/, "");
  const secret = process.env.INBOX_SECRET;
  if (!consoleUrl || !secret) return NextResponse.json({ error: unavailable }, { status: 503 });

  const raw = await req.text();
  if (raw.length > 20_000) return NextResponse.json({ error: "Your request is too long." }, { status: 413 });
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  // Bots fill every field and submit instantly: pretend it worked, store nothing.
  const startedAt = Number(body.startedAt);
  if (body.fax || !Number.isFinite(startedAt) || Date.now() - startedAt < 3000) return NextResponse.json({ ok: true });
  if (body.terms !== true) return NextResponse.json({ error: "Please accept the terms of service." }, { status: 400 });

  const { fax: _fax, startedAt: _s, terms: _t, ...request } = body;
  try {
    const res = await fetch(`${consoleUrl}/api/inbox`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify(request),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const j = await res.json().catch(() => ({}));
    if (res.status === 400) return NextResponse.json({ error: j.error ?? "Please check the form." }, { status: 400 });
    if (!res.ok) return NextResponse.json({ error: unavailable }, { status: 502 });
    return NextResponse.json({ ok: true, ref: j.ref, confirmed: !!j.confirmed });
  } catch {
    return NextResponse.json({ error: unavailable }, { status: 502 });
  }
}
