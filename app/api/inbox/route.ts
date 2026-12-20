import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { archiveEnabled } from "@/lib/gcp";
import { readInbox, updateInbox } from "@/lib/inboxStore";
import { parseRequest, REQUEST_LABEL, requestSummary, type RequestStatus, type SiteRequest } from "@/lib/inbox";
import { notifyAddress, sendMail, smtpConfig } from "@/lib/mail";
import { uid } from "@/lib/crm";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Demandes de commande de la vitrine.
//   POST  : appelé par le serveur de la vitrine, avec « Authorization: Bearer INBOX_SECRET » (hors mot de passe console).
//   GET   : liste pour la console (protégé par le mot de passe de la console).
//   PATCH : changement de statut ou de notes depuis la console (idem).

function authorized(req: Request) {
  const secret = process.env.INBOX_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || secret.length < 16) return false;
  const a = Buffer.from(got), b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (!archiveEnabled()) return NextResponse.json({ error: "Order storage is not configured." }, { status: 503 });
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = parseRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const now = new Date().toISOString();
  const request: SiteRequest = { id: uid("req"), createdAt: now, updatedAt: now, status: "nouvelle", ...parsed.value };
  try {
    await updateInbox((inbox) => { inbox.requests.push(request); });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }

  // Emails : alerte pour vous, accusé de réception pour le client. Un échec d'envoi ne fait pas échouer la commande.
  const mail: { notified: boolean; confirmed: boolean } = { notified: false, confirmed: false };
  if (smtpConfig()) {
    const to = notifyAddress();
    const ref = request.id.slice(-6).toUpperCase();
    await Promise.all([
      to && sendMail({
        to,
        replyTo: request.email,
        subject: `Nouvelle demande de commande · ${request.company || request.name} · ${request.niche}`,
        text: `Nouvelle demande reçue depuis le site (réf. ${ref}). Elle est dans la console : CRM → Demandes du site.\n\n${requestSummary(request)}`,
      }).then(() => { mail.notified = true; }).catch(() => {}),
      sendMail({
        to: request.email,
        subject: `We received your order request (ref. ${ref})`,
        text:
          `Hello ${request.name},\n\nThank you for your request. We are now selecting websites that match your niche and budget. ` +
          `Within two business days, you will receive your tailored selection with exact prices and a secure payment link. ` +
          `Nothing is charged before you approve it.\n\nYour request:\n\n${requestSummary(request)}\n\nReply to this email if you want to change anything.`,
      }).then(() => { mail.confirmed = true; }).catch(() => {}),
    ]);
  }
  return NextResponse.json({ ok: true, ref: request.id.slice(-6).toUpperCase(), ...mail });
}

export async function GET() {
  if (!archiveEnabled()) return NextResponse.json({ error: "Sauvegarde cloud désactivée (GCP_SERVICE_ACCOUNT_KEY absente)." }, { status: 503 });
  try {
    const inbox = await readInbox();
    return NextResponse.json({
      ...inbox,
      config: { mail: !!smtpConfig(), stripe: !!process.env.STRIPE_SECRET_KEY, webhook: !!process.env.STRIPE_WEBHOOK_SECRET, secret: (process.env.INBOX_SECRET ?? "").length >= 16 },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  if (!archiveEnabled()) return NextResponse.json({ error: "Sauvegarde cloud désactivée." }, { status: 503 });
  let b: { id?: string; status?: string; notes?: string; quoteSent?: boolean; remove?: boolean };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 }); }
  if (b.status && !(b.status in REQUEST_LABEL)) return NextResponse.json({ error: "Statut invalide." }, { status: 400 });
  try {
    const found = await updateInbox((inbox) => {
      const r = inbox.requests.find((x) => x.id === b.id);
      if (!r) return null;
      if (b.remove) { inbox.requests = inbox.requests.filter((x) => x.id !== b.id); return r; }
      const now = new Date().toISOString();
      if (b.status) {
        r.status = b.status as RequestStatus;
        if (b.status === "payee" && !r.paidAt) r.paidAt = now;
      }
      if (typeof b.notes === "string") r.notes = b.notes.slice(0, 5000);
      if (b.quoteSent && r.quote) { r.quote.sentAt = now; if (r.status === "nouvelle") r.status = "devis_envoye"; }
      r.updatedAt = now;
      return r;
    });
    if (!found) return NextResponse.json({ error: "Demande introuvable." }, { status: 404 });
    return NextResponse.json({ ok: true, request: found });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
