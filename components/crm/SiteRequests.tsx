"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DataTable, ErrorBox, Field } from "../ui";
import { dateFr } from "./Prospects";
import { REQUEST_LABEL, REQUEST_STATUSES, SITE_FORMATS, usd, type Inbox, type RequestStatus, type SiteRequest } from "@/lib/inbox";

type Config = { mail: boolean; stripe: boolean; webhook: boolean; secret: boolean };
type Loaded = Inbox & { config: Config };

async function api(method: string, url: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
  return j;
}

/** Demandes de commande reçues depuis la vitrine : devis, lien de paiement Stripe, suivi jusqu'à la publication. */
export function SiteRequests({ onCount }: { onCount?: (n: number) => void }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [status, setStatus] = useState<RequestStatus | "">("");

  const load = useCallback(async () => {
    setError(null);
    try { setData(await api("GET", "/api/inbox")); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { onCount?.(data?.requests.filter((r) => r.status === "nouvelle").length ?? 0); }, [data, onCount]);

  const replace = (r: SiteRequest) => setData((d) => d && { ...d, requests: d.requests.map((x) => (x.id === r.id ? r : x)) });
  const rows = useMemo(
    () => (data?.requests ?? []).filter((r) => !status || r.status === status).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [data, status],
  );
  const open = data?.requests.find((r) => r.id === openId);
  const paidTotal = (data?.requests ?? []).reduce((s, r) => s + (r.paidCents ?? 0), 0);

  if (!data && !error) return <p className="muted">Chargement des demandes…</p>;

  return (
    <>
      <ErrorBox error={error} />
      {data && <SetupNotice config={data.config} />}
      {open ? (
        <RequestDetail key={open.id} r={open} config={data!.config} onBack={() => setOpenId(null)} onChange={replace}
          onRemoved={() => { setOpenId(null); load(); }} />
      ) : (
        <div className="card">
          <div className="actions">
            <h2 className="grow">Demandes du site ({rows.length})</h2>
            <span className="small muted">Encaissé : <b>{usd(paidTotal)}</b></span>
            <select value={status} onChange={(e) => setStatus(e.target.value as RequestStatus | "")}>
              <option value="">Tous les statuts</option>
              {REQUEST_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <button className="btn sm" onClick={load}>Actualiser</button>
          </div>
          <p className="small muted">
            Commandes envoyées depuis le formulaire de la vitrine (communes à tous les projets). Ouvrez une demande pour préparer
            le devis, créer le lien de paiement Stripe et l&apos;envoyer au client. Le statut passe à « Payée » automatiquement.
          </p>
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            exportName="demandes-site"
            empty="Aucune demande pour l'instant."
            columns={[
              { key: "createdAt", label: "Reçue", render: (r) => dateFr(r.createdAt) },
              { key: "name", label: "Client", value: (r) => `${r.name} ${r.company ?? ""}`, render: (r) => (
                <button className="link" onClick={() => setOpenId(r.id)}>{r.company ? `${r.company} · ${r.name}` : r.name}</button>
              ) },
              { key: "website", label: "Site" },
              { key: "niche", label: "Niche" },
              { key: "quantity", label: "Liens", numeric: true },
              { key: "budget", label: "Budget" },
              { key: "quote", label: "Devis", value: (r) => r.quote?.amountCents ?? 0, render: (r) => (r.quote ? usd(r.quote.amountCents) : "–"), numeric: true },
              { key: "status", label: "Statut", render: (r) => <span className={`badge rq-${r.status}`}>{REQUEST_LABEL[r.status]}</span> },
            ]}
          />
        </div>
      )}
    </>
  );
}

function SetupNotice({ config }: { config: Config }) {
  const missing = [
    !config.secret && <li key="s"><code>INBOX_SECRET</code> (au moins 16 caractères, la même valeur sur la vitrine) : sans lui, le formulaire du site ne peut rien envoyer.</li>,
    !config.stripe && <li key="k"><code>STRIPE_SECRET_KEY</code> : pour créer les liens de paiement.</li>,
    !config.webhook && <li key="w"><code>STRIPE_WEBHOOK_SECRET</code> : pour que les paiements soient marqués « Payée » automatiquement.</li>,
    !config.mail && <li key="m">Variables SMTP : pour recevoir les alertes et envoyer les accusés de réception et les devis.</li>,
  ].filter(Boolean);
  if (!missing.length) return null;
  return (
    <div className="card notice">
      <b>Configuration à terminer sur Vercel (projet console)</b>, puis redéployez (voir le README, section « Commandes et paiement ») :
      <ul className="small">{missing}</ul>
    </div>
  );
}

function RequestDetail({ r, config, onBack, onChange, onRemoved }: {
  r: SiteRequest; config: Config; onBack: () => void; onChange: (r: SiteRequest) => void; onRemoved: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState(r.notes ?? "");
  const [amount, setAmount] = useState(r.quote ? String(r.quote.amountCents / 100) : "");
  const [description, setDescription] = useState(
    r.quote?.description ?? `${r.quantity} editorial placement${r.quantity > 1 ? "s" : ""} · ${r.niche}${r.company ? ` · ${r.company}` : ""}`,
  );
  const [selection, setSelection] = useState("");
  const [email, setEmail] = useState<{ subject: string; text: string } | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const patch = (body: Record<string, unknown>) => run(async () => { const j = await api("PATCH", "/api/inbox", { id: r.id, ...body }); onChange(j.request); });
  const createLink = () => run(async () => {
    const j = await api("POST", "/api/stripe/link", { id: r.id, amount: Number(amount), description });
    onChange(j.request);
  });
  const draftEmail = () => {
    if (!r.quote?.url) return;
    setEmail({
      subject: `Your tailored selection and payment link`,
      text:
        `Hello ${r.name},\n\nThank you for your request. Here is the selection we prepared for ${r.website}:\n\n` +
        `${selection.trim() || "[List the websites, formats and prices here]"}\n\n` +
        `Total: ${usd(r.quote.amountCents)} (${r.quote.description})\n\n` +
        `To confirm the order, please pay securely here (card, Apple Pay, Google Pay; an invoice is issued automatically):\n${r.quote.url}\n\n` +
        `We start as soon as the payment is received. Reply to this email if you want to change anything.\n`,
    });
  };
  const sendEmail = () => run(async () => {
    if (!email) return;
    await api("POST", "/api/crm/send", { to: r.email, subject: email.subject, text: email.text });
    const j = await api("PATCH", "/api/inbox", { id: r.id, quoteSent: true });
    onChange(j.request);
    setEmail(null);
  });
  const markSent = () => patch({ quoteSent: true });

  return (
    <div className="card">
      <div className="actions">
        <button className="btn ghost sm" onClick={onBack}>← Toutes les demandes</button>
        <h2 className="grow">{r.company ? `${r.company} · ${r.name}` : r.name}</h2>
        <select value={r.status} disabled={busy} onChange={(e) => patch({ status: e.target.value })}>
          {REQUEST_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      <ErrorBox error={error} />

      <div className="grid-2">
        <div>
          <h3>Demande du client</h3>
          <dl className="kv small">
            <dt>Reçue le</dt><dd>{new Date(r.createdAt).toLocaleString("fr-FR")}</dd>
            <dt>Email</dt><dd><a href={`mailto:${r.email}`}>{r.email}</a></dd>
            <dt>Site</dt><dd>{r.website}</dd>
            {r.targetUrls && <><dt>Pages à promouvoir</dt><dd className="pre">{r.targetUrls}</dd></>}
            <dt>Niche</dt><dd>{r.niche}</dd>
            <dt>Formats</dt><dd>{r.formats.map((f) => SITE_FORMATS[f] ?? f).join(" · ")}</dd>
            <dt>Nombre de liens</dt><dd>{r.quantity}</dd>
            {r.budget && <><dt>Budget</dt><dd>{r.budget}</dd></>}
            {r.market && <><dt>Marché / langue</dt><dd>{r.market}</dd></>}
            {r.anchors && <><dt>Ancres / mots-clés</dt><dd className="pre">{r.anchors}</dd></>}
            {r.message && <><dt>Message</dt><dd className="pre">{r.message}</dd></>}
          </dl>
          <Field label="Notes internes">
            <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (r.notes ?? "") && patch({ notes })} />
          </Field>
        </div>

        <div>
          <h3>Devis et paiement</h3>
          {r.status === "payee" || r.paidAt ? (
            <p><span className="badge rq-payee">Payée</span> {usd(r.paidCents ?? r.quote?.amountCents ?? 0)} le {dateFr(r.paidAt)}
              {r.paymentRef && <span className="small muted"> · Stripe {r.paymentRef}</span>}</p>
          ) : (
            <>
              <p className="small muted">
                Préparez la sélection de sites (onglets Collecte et Prospects), fixez le prix total, puis créez le lien de paiement.
                Le client paie sur une page Stripe ; la facture est créée automatiquement.
              </p>
              <div className="row wrap">
                <Field label="Montant total (USD)">
                  <input type="number" min={1} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: 140 }} />
                </Field>
                <Field label="Description (page de paiement et facture)">
                  <input value={description} onChange={(e) => setDescription(e.target.value)} style={{ minWidth: 320 }} />
                </Field>
              </div>
              <div className="actions">
                <button className="btn primary" disabled={busy || !config.stripe || !(Number(amount) >= 1) || !description.trim()} onClick={createLink}>
                  {r.quote?.url ? "Recréer le lien (nouveau prix)" : "Créer le lien de paiement Stripe"}
                </button>
                {!config.stripe && <span className="small error-text">STRIPE_SECRET_KEY manquante.</span>}
              </div>
            </>
          )}

          {r.quote?.url && !r.paidAt && (
            <>
              <p className="small">
                Lien de paiement ({usd(r.quote.amountCents)}) : <a href={r.quote.url} target="_blank" rel="noreferrer">{r.quote.url}</a>{" "}
                <button className="btn ghost sm" onClick={() => navigator.clipboard.writeText(r.quote!.url!)}>Copier</button>
                {r.quote.sentAt && <span className="muted"> · envoyé le {dateFr(r.quote.sentAt)}</span>}
              </p>
              <Field label="Sélection proposée (sites, formats, prix) : reprise dans l'email" hint="Une ligne par site, par exemple : Travel blog (US, 40k visits/month) · Guest post · $220">
                <textarea rows={5} value={selection} onChange={(e) => setSelection(e.target.value)} />
              </Field>
              <div className="actions">
                <button className="btn" onClick={draftEmail}>Préparer l&apos;email au client</button>
                <button className="btn ghost sm" disabled={busy} onClick={markSent}>Noter le devis comme envoyé</button>
              </div>
            </>
          )}

          {email && (
            <div className="card">
              <Field label="Objet"><input value={email.subject} onChange={(e) => setEmail({ ...email, subject: e.target.value })} /></Field>
              <Field label={`Message à ${r.email}`}><textarea rows={14} value={email.text} onChange={(e) => setEmail({ ...email, text: e.target.value })} /></Field>
              <div className="actions">
                <button className="btn primary" disabled={busy || !config.mail} onClick={sendEmail}>Envoyer</button>
                <button className="btn ghost" onClick={() => navigator.clipboard.writeText(email.text)}>Copier le texte</button>
                <button className="btn ghost" onClick={() => setEmail(null)}>Fermer</button>
                {!config.mail && <span className="small muted">Envoi non configuré (SMTP) : copiez le texte dans votre messagerie.</span>}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="actions">
        <button className="btn ghost sm danger" disabled={busy}
          onClick={() => confirm("Supprimer définitivement cette demande ?") && run(async () => { await api("PATCH", "/api/inbox", { id: r.id, remove: true }); onRemoved(); })}>
          Supprimer la demande
        </button>
      </div>
    </div>
  );
}
