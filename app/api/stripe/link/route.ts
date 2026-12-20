import { NextResponse } from "next/server";
import { updateInbox, readInbox } from "@/lib/inboxStore";
import { stripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Crée le lien de paiement Stripe d'un devis (protégé par le mot de passe de la console).
// POST { id, amount (USD), description } → Payment Link réutilisable, désactivé automatiquement après paiement.
export async function POST(req: Request) {
  let b: { id?: string; amount?: number; description?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 }); }
  const amountCents = Math.round(Number(b.amount) * 100);
  const description = String(b.description ?? "").trim().slice(0, 250);
  if (!(amountCents >= 100 && amountCents <= 10_000_000)) return NextResponse.json({ error: "Montant entre 1 et 100 000 dollars." }, { status: 400 });
  if (!description) return NextResponse.json({ error: "Description obligatoire (elle apparaît sur la page de paiement et la facture)." }, { status: 400 });

  try {
    const request = (await readInbox()).requests.find((r) => r.id === b.id);
    if (!request) return NextResponse.json({ error: "Demande introuvable." }, { status: 404 });
    if (request.status === "payee") return NextResponse.json({ error: "Cette demande est déjà payée." }, { status: 409 });

    // Ancien lien encore actif : on le désactive pour qu'un seul prix soit payable.
    if (request.quote?.linkId) await stripe(`payment_links/${request.quote.linkId}`, { active: false }).catch(() => {});

    const siteUrl = (process.env.SITE_URL || "").replace(/\/$/, "");
    const price = await stripe<{ id: string }>("prices", {
      currency: "usd",
      unit_amount: amountCents,
      product_data: { name: description },
    });
    const link = await stripe<{ id: string; url: string }>("payment_links", {
      line_items: [{ price: price.id, quantity: 1 }],
      metadata: { request_id: request.id },
      payment_intent_data: { metadata: { request_id: request.id } },
      invoice_creation: { enabled: true, invoice_data: { metadata: { request_id: request.id } } },
      ...(siteUrl ? { after_completion: { type: "redirect", redirect: { url: `${siteUrl}/payment-complete` } } } : {}),
    });

    const quote = { amountCents, currency: "usd" as const, description, createdAt: new Date().toISOString(), linkId: link.id, url: link.url };
    const updated = await updateInbox((inbox) => {
      const r = inbox.requests.find((x) => x.id === request.id);
      if (r) { r.quote = quote; r.updatedAt = quote.createdAt; }
      return r;
    });
    return NextResponse.json({ ok: true, request: updated });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
