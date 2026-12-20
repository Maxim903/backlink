import { NextResponse } from "next/server";
import { updateInbox } from "@/lib/inboxStore";
import { stripe, verifyStripeSignature } from "@/lib/stripe";
import { notifyAddress, sendMail, smtpConfig } from "@/lib/mail";
import { usd } from "@/lib/inbox";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Webhook Stripe (hors mot de passe console, authentifié par la signature Stripe).
// Événements utiles : checkout.session.completed et checkout.session.async_payment_succeeded.
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "STRIPE_WEBHOOK_SECRET absent." }, { status: 503 });
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), secret)) {
    return NextResponse.json({ error: "Signature invalide." }, { status: 400 });
  }
  const event = JSON.parse(raw) as { type: string; data: { object: Record<string, any> } };
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return NextResponse.json({ received: true, ignored: event.type });
  }
  const session = event.data.object;
  if (session.payment_status !== "paid") return NextResponse.json({ received: true, pending: true });

  const linkId: string | undefined = session.payment_link ?? undefined;
  const requestId: string | undefined = session.metadata?.request_id;
  const paid = await updateInbox((inbox) => {
    const r = inbox.requests.find((x) => (requestId && x.id === requestId) || (linkId && x.quote?.linkId === linkId));
    if (!r || r.paymentRef === session.id) return null; // inconnu, ou événement déjà traité
    const now = new Date().toISOString();
    r.status = "payee";
    r.paidAt = now;
    r.paidCents = session.amount_total ?? r.quote?.amountCents;
    r.paymentRef = session.id;
    r.updatedAt = now;
    return r;
  });

  if (paid) {
    if (paid.quote?.linkId) await stripe(`payment_links/${paid.quote.linkId}`, { active: false }).catch(() => {});
    const to = notifyAddress();
    if (smtpConfig() && to) {
      await sendMail({
        to,
        subject: `Paiement reçu · ${paid.company || paid.name} · ${usd(paid.paidCents ?? 0)}`,
        text: `La demande de ${paid.name} (${paid.email}) est payée : ${usd(paid.paidCents ?? 0)}.\nDevis : ${paid.quote?.description ?? ""}\n\nVous pouvez lancer les publications. Console : CRM → Demandes du site.`,
      }).catch(() => {});
    }
  }
  return NextResponse.json({ received: true, updated: !!paid });
}
