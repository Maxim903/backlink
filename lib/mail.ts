import "server-only";
import nodemailer from "nodemailer";

// Envoi d'emails par SMTP (Gmail, Brevo, OVH, Office 365…), configuré par variables d'environnement.
export function smtpConfig() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  const from = process.env.MAIL_FROM || user;
  if (!host || !user || !pass || !from) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  return { host, port, user, pass, from, replyTo: process.env.MAIL_REPLY_TO || undefined };
}

export const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
export const addressOf = (from: string) => from.match(/<([^>]+)>/)?.[1] ?? from;

/** Adresse qui reçoit les alertes de commande : ORDER_NOTIFY_TO, sinon MAIL_REPLY_TO, sinon MAIL_FROM. */
export function notifyAddress(): string | null {
  const c = smtpConfig();
  const a = process.env.ORDER_NOTIFY_TO || c?.replyTo || c?.from;
  return a ? addressOf(a) : null;
}

export async function sendMail(m: { to: string; subject: string; text: string; replyTo?: string; headers?: Record<string, string> }) {
  const c = smtpConfig();
  if (!c) throw new Error("Envoi non configuré : SMTP_HOST, SMTP_USER, SMTP_PASSWORD et MAIL_FROM sont requis.");
  const transport = nodemailer.createTransport({ host: c.host, port: c.port, secure: c.port === 465, auth: { user: c.user, pass: c.pass } });
  return transport.sendMail({ from: c.from, to: m.to, replyTo: m.replyTo ?? c.replyTo, subject: m.subject, text: m.text, headers: m.headers });
}
