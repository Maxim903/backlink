import { NextResponse } from "next/server";
import { addressOf, EMAIL_RE, sendMail, smtpConfig } from "@/lib/mail";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Envoi des emails du CRM par SMTP (configuration dans lib/mail.ts).
const smtp = smtpConfig;
const EMAIL = EMAIL_RE;

/** GET : l'envoi est-il configuré, et depuis quelle adresse. */
export async function GET() {
  const c = smtp();
  return NextResponse.json(c ? { configured: true, from: c.from } : { configured: false });
}

/** POST { to, subject, text } : envoie un email texte. */
export async function POST(req: Request) {
  const c = smtp();
  if (!c) return NextResponse.json({ error: "Envoi non configuré : SMTP_HOST, SMTP_USER, SMTP_PASSWORD et MAIL_FROM sont requis." }, { status: 503 });
  let body: { to?: string; subject?: string; text?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 }); }
  const to = String(body.to ?? "").trim();
  const subject = String(body.subject ?? "").trim();
  const text = String(body.text ?? "");
  if (!EMAIL.test(to)) return NextResponse.json({ error: `Adresse invalide : ${to || "(vide)"}` }, { status: 400 });
  if (!subject || !text.trim()) return NextResponse.json({ error: "Objet et message obligatoires." }, { status: 400 });
  if (subject.length > 300 || text.length > 50_000) return NextResponse.json({ error: "Message trop long." }, { status: 400 });

  try {
    const info = await sendMail({
      to,
      subject,
      text,
      headers: { "List-Unsubscribe": `<mailto:${addressOf(c.replyTo ?? c.from)}?subject=STOP>` },
    });
    return NextResponse.json({ ok: true, messageId: info.messageId });
  } catch (e) {
    return NextResponse.json({ error: `Envoi impossible : ${(e as Error).message}` }, { status: 502 });
  }
}
