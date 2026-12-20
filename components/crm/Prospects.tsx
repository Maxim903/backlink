"use client";

import { useMemo, useState } from "react";
import { useCrm } from "./CrmProvider";
import { DataTable, ErrorBox, Field } from "../ui";
import { fmt, normalizeDomain } from "@/lib/client";
import { AiWriter, ProspectInsights, type AiDraft } from "./Agent";
import {
  ACTIVITY_LABEL, KIND_LABEL, OFFER_LABEL, ORDER_LABEL, STAGES, STAGE_LABEL, addDays, isOpen, renderTemplate,
  stageAfterEmail, today, uid, upsertProspects,
  type Activity, type ActivityType, type Offer, type OfferType, type Prospect, type ProspectKind, type Stage,
} from "@/lib/crm";

export const eur = (n: unknown) =>
  typeof n === "number" ? n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }) : "–";

export const dateFr = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("fr-FR") : "–");

export function StageBadge({ stage }: { stage: Stage }) {
  return <span className={`badge st-${stage}`}>{STAGE_LABEL[stage]}</span>;
}

// ---------------------------------------------------------------------------
// Liste des prospects

export function ProspectList({ onOpen }: { onOpen: (id: string) => void }) {
  const { crm, mutate } = useCrm();
  const [kind, setKind] = useState<ProspectKind | "">("");
  const [stage, setStage] = useState<Stage | "" | "ouverts">("ouverts");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);

  const rows = useMemo(
    () =>
      crm.prospects
        .filter((p) => (!kind || p.kind === kind) && (!stage || (stage === "ouverts" ? isOpen(p.stage) : p.stage === stage)))
        .sort((a, b) => (a.nextActionAt ?? "9999").localeCompare(b.nextActionAt ?? "9999") || b.updatedAt.localeCompare(a.updatedAt)),
    [crm.prospects, kind, stage],
  );

  const setStageFor = (ids: string[], s: Stage) =>
    mutate((d) => {
      const now = new Date().toISOString();
      const acts: Activity[] = [];
      const prospects = d.prospects.map((p) => {
        if (!ids.includes(p.id) || p.stage === s) return p;
        acts.push({ id: uid("a"), prospectId: p.id, at: now, type: "etape", body: `${STAGE_LABEL[p.stage]} → ${STAGE_LABEL[s]}` });
        return { ...p, stage: s, updatedAt: now };
      });
      return { ...d, prospects, activities: [...d.activities, ...acts] };
    });

  const remove = (ids: string[]) =>
    mutate((d) => ({
      ...d,
      prospects: d.prospects.filter((p) => !ids.includes(p.id)),
      activities: d.activities.filter((a) => !ids.includes(a.prospectId)),
    }));

  const day = today();

  return (
    <div className="card">
      <div className="actions">
        <h2 className="grow">Prospects ({fmt.int(rows.length)})</h2>
        <button className="btn sm" onClick={() => setAdding(!adding)}>{adding ? "Annuler" : "+ Ajouter un prospect"}</button>
      </div>
      {adding && <AddProspect onDone={(id) => { setAdding(false); if (id) onOpen(id); }} />}

      <div className="form-grid">
        <Field label="Type">
          <select value={kind} onChange={(e) => setKind(e.target.value as ProspectKind | "")}>
            <option value="">Sources et cibles</option>
            <option value="source">Sources (vendeurs)</option>
            <option value="cible">Cibles (acheteurs)</option>
          </select>
        </Field>
        <Field label="Étape">
          <select value={stage} onChange={(e) => setStage(e.target.value as Stage | "" | "ouverts")}>
            <option value="ouverts">En cours (non clos)</option>
            <option value="">Toutes</option>
            {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </Field>
      </div>

      {selected.size > 0 && (
        <div className="actions">
          <span className="small"><b>{selected.size}</b> sélectionné(s) :</span>
          <select defaultValue="" onChange={(e) => { if (e.target.value) { setStageFor([...selected], e.target.value as Stage); e.target.value = ""; } }}>
            <option value="">Passer à l&apos;étape…</option>
            {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <button className="btn ghost sm danger" onClick={() => {
            if (confirm(`Supprimer ${selected.size} prospect(s) et leur historique ?`)) { remove([...selected]); setSelected(new Set()); }
          }}>Supprimer</button>
          <button className="link small" onClick={() => setSelected(new Set())}>Désélectionner</button>
        </div>
      )}

      <DataTable
        rows={rows}
        rowKey={(p) => p.id}
        selected={selected}
        onToggle={(k, on) => setSelected((s) => { const n = new Set(s); if (on) n.add(k); else n.delete(k); return n; })}
        onToggleAll={(keys, on) => setSelected((s) => { const n = new Set(s); keys.forEach((k) => (on ? n.add(k) : n.delete(k))); return n; })}
        exportName="crm-prospects"
        columns={[
          { key: "domain", label: "Prospect", render: (p) => <button className="link" onClick={() => onOpen(p.id)}><b>{p.domain}</b></button> },
          { key: "kind", label: "Type", value: (p) => (p.kind === "source" ? "Source" : "Cible") },
          { key: "stage", label: "Étape", value: (p) => STAGE_LABEL[p.stage], render: (p) => <StageBadge stage={p.stage} /> },
          { key: "contact", label: "Contact", value: (p) => [p.contactName, p.email].filter(Boolean).join(" · ") || "", render: (p) => p.email ? <span>{p.contactName && <>{p.contactName}<br /></>}<span className="small muted">{p.email}</span></span> : <span className="small error-text">email manquant</span> },
          { key: "lastContactAt", label: "Dernier contact", value: (p) => p.lastContactAt ?? "", render: (p) => dateFr(p.lastContactAt) },
          {
            key: "nextActionAt", label: "Prochaine action", value: (p) => p.nextActionAt ?? "",
            render: (p) => p.nextActionAt && isOpen(p.stage)
              ? <span className={p.nextActionAt.slice(0, 10) < day ? "error-text" : p.nextActionAt.slice(0, 10) === day ? "warn-text" : undefined}>
                  {dateFr(p.nextActionAt)}{p.nextActionNote ? ` · ${p.nextActionNote}` : ""}
                </span>
              : "–",
          },
          { key: "related", label: "Lié à", value: (p) => (p.related ?? []).join(", "), render: (p) => <span className="small">{(p.related ?? []).slice(0, 3).join(", ")}{(p.related?.length ?? 0) > 3 ? ` +${p.related!.length - 3}` : ""}</span> },
          { key: "format", label: "Format", value: (p) => p.format ?? "" },
          { key: "rank", label: "Rank", numeric: true },
          { key: "score", label: "Score IA", numeric: true, value: (p) => p.analysis?.result.score ?? null, render: (p) => p.analysis ? <span title={p.analysis.result.synthese}>{p.analysis.result.score}</span> : "–" },
          { key: "niche", label: "Niche" },
        ]}
        empty="Aucun prospect. Ajoutez-en depuis l'étape Couples (vues Sources et Cibles) ou avec « Ajouter un prospect »."
      />
    </div>
  );
}

function AddProspect({ onDone }: { onDone: (id?: string) => void }) {
  const { crm, mutate } = useCrm();
  const [domain, setDomain] = useState("");
  const [kind, setKind] = useState<ProspectKind>("source");
  const [email, setEmail] = useState("");
  const [contactName, setContactName] = useState("");
  const submit = () => {
    const d = normalizeDomain(domain);
    if (!d) return;
    const existing = crm.prospects.find((p) => p.domain === d && p.kind === kind);
    if (existing) return onDone(existing.id);
    mutate((data) => upsertProspects(data, [{ domain: d, kind, email: email.trim() || undefined, contactName: contactName.trim() || undefined }]).data);
    onDone();
  };
  return (
    <div className="form-grid">
      <Field label="Domaine"><input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="exemple.fr" /></Field>
      <Field label="Type">
        <select value={kind} onChange={(e) => setKind(e.target.value as ProspectKind)}>
          <option value="source">Source (vendeur)</option>
          <option value="cible">Cible (acheteur)</option>
        </select>
      </Field>
      <Field label="Contact"><input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Prénom Nom" /></Field>
      <Field label="Email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="contact@exemple.fr" /></Field>
      <div className="field"><span className="field-label">&nbsp;</span><button className="btn primary" disabled={!normalizeDomain(domain)} onClick={submit}>Ajouter</button></div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fiche prospect

export function ProspectDetail({ id, onClose, onNewOrder }: { id: string; onClose: () => void; onNewOrder: (target?: string, source?: string) => void }) {
  const { crm, mutate, mail } = useCrm();
  const p = crm.prospects.find((x) => x.id === id);
  const [tab, setTab] = useState<"email" | "log">("email");
  if (!p) return <div className="card"><p className="muted">Prospect introuvable.</p><button className="btn sm" onClick={onClose}>Fermer</button></div>;

  const patch = (changes: Partial<Prospect>) =>
    mutate((d) => ({ ...d, prospects: d.prospects.map((x) => (x.id === id ? { ...x, ...changes, updatedAt: new Date().toISOString() } : x)) }));

  const changeStage = (s: Stage) => {
    if (s === p.stage) return;
    mutate((d) => ({
      ...d,
      prospects: d.prospects.map((x) => (x.id === id ? { ...x, stage: s, updatedAt: new Date().toISOString() } : x)),
      activities: [...d.activities, { id: uid("a"), prospectId: id, at: new Date().toISOString(), type: "etape", body: `${STAGE_LABEL[p.stage]} → ${STAGE_LABEL[s]}` }],
    }));
  };

  const activities = crm.activities.filter((a) => a.prospectId === id).sort((a, b) => b.at.localeCompare(a.at));
  const orders = crm.orders.filter((o) => (p.kind === "source" ? o.sourceDomain : o.targetDomain) === p.domain);

  return (
    <div className="card prospect-card">
      <div className="actions">
        <div className="grow">
          <div className="small muted">{KIND_LABEL[p.kind]}{p.niche ? ` · ${p.niche}` : ""}</div>
          <h2 className="prospect-title">
            <a href={`https://${p.domain}`} target="_blank" rel="noreferrer noopener">{p.domain}</a> <StageBadge stage={p.stage} />
          </h2>
        </div>
        <button className="btn sm" onClick={() => onNewOrder(p.kind === "cible" ? p.domain : undefined, p.kind === "source" ? p.domain : undefined)}>+ Commande</button>
        <button className="btn ghost sm" onClick={onClose}>Fermer</button>
      </div>

      <div className="form-grid">
        <Field label="Étape">
          <select value={p.stage} onChange={(e) => changeStage(e.target.value as Stage)}>
            {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Contact"><input value={p.contactName ?? ""} onChange={(e) => patch({ contactName: e.target.value })} placeholder="Prénom Nom" /></Field>
        <Field label="Email"><input type="email" value={p.email ?? ""} onChange={(e) => patch({ email: e.target.value.trim() })} placeholder="contact@…" /></Field>
        <Field label="Téléphone"><input value={p.phone ?? ""} onChange={(e) => patch({ phone: e.target.value })} /></Field>
        <Field label="Page contact" hint="Formulaire ou page « contact » du site.">
          <input value={p.contactUrl ?? ""} onChange={(e) => patch({ contactUrl: e.target.value })} placeholder={`https://${p.domain}/contact`} />
        </Field>
        <Field label="Prochaine action le">
          <input type="date" value={p.nextActionAt?.slice(0, 10) ?? ""} onChange={(e) => patch({ nextActionAt: e.target.value ? new Date(`${e.target.value}T09:00:00`).toISOString() : undefined })} />
        </Field>
        <Field label="Prochaine action"><input value={p.nextActionNote ?? ""} onChange={(e) => patch({ nextActionNote: e.target.value })} placeholder="Relancer, appeler…" /></Field>
      </div>
      <Field label="Notes">
        <textarea rows={3} value={p.notes ?? ""} onChange={(e) => patch({ notes: e.target.value })} />
      </Field>
      <div className="small muted mt-s">
        {p.related?.length ? <>{p.kind === "source" ? "Opportunité pour" : "Sources possibles"} : {p.related.join(", ")} · </> : null}
        {p.format && <>Format observé : {p.format} · </>}
        Rank {p.rank ?? "–"} · Spam {p.spamScore ?? "–"} · Trafic {fmt.int(p.traffic ?? undefined)}
        {p.contactUrl && <> · <a href={p.contactUrl} target="_blank" rel="noreferrer noopener">page contact</a></>}
      </div>

      {(p.enrichedAt || p.company || p.emailsFound?.length) && (
        <div className="small mt-s site-facts">
          {p.company && <span><span className="muted">Société :</span> {p.company}</span>}
          {p.siren && <span><a href={`https://annuaire-entreprises.data.gouv.fr/entreprise/${p.siren}`} target="_blank" rel="noreferrer noopener">SIREN {p.siren}</a></span>}
          {p.director && <span><span className="muted">Dir. publication :</span> {p.director}</span>}
          {p.domainCreatedAt && <span><span className="muted">Domaine créé le</span> {dateFr(p.domainCreatedAt)}</span>}
          {p.domainExpiresAt && <span><span className="muted">expire le</span> {dateFr(p.domainExpiresAt)}</span>}
          {p.registrar && <span><span className="muted">Registrar :</span> {p.registrar}</span>}
          {p.referringDomains != null && <span><span className="muted">Domaines référents :</span> {fmt.int(p.referringDomains)}</span>}
          {p.adsUrl && <a href={p.adsUrl} target="_blank" rel="noreferrer noopener">page publicité</a>}
          {p.legalUrl && <a href={p.legalUrl} target="_blank" rel="noreferrer noopener">mentions légales</a>}
          {(p.socials ?? []).map((u) => <a key={u} href={u} target="_blank" rel="noreferrer noopener">{u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}</a>)}
          {(p.emailsFound?.length ?? 0) > 1 && (
            <span>
              <span className="muted">Autres emails :</span>{" "}
              {p.emailsFound!.filter((e) => e !== p.email).map((e) => (
                <button key={e} className="link small mr-s" title="Utiliser cet email" onClick={() => patch({ email: e })}>{e}</button>
              ))}
            </span>
          )}
          {(p.phonesFound?.length ?? 0) > 1 && <span><span className="muted">Autres téléphones :</span> {p.phonesFound!.filter((x) => x !== p.phone).join(", ")}</span>}
        </div>
      )}

      <ProspectInsights p={p} />

      <div className="tabs mt">
        <button className={tab === "email" ? "on" : ""} onClick={() => setTab("email")}>Écrire un email</button>
        <button className={tab === "log" ? "on" : ""} onClick={() => setTab("log")}>Noter une action</button>
      </div>
      {tab === "email" ? <Composer key={p.id} prospect={p} configured={mail.configured} from={mail.from} /> : <LogAction key={p.id} prospect={p} />}

      {p.kind === "source" && <Offers domain={p.domain} />}

      {orders.length > 0 && (
        <>
          <h3 className="mt">Commandes ({orders.length})</h3>
          <table>
            <thead><tr><th>Date</th><th>{p.kind === "source" ? "Cible" : "Source"}</th><th>Type</th><th>Statut</th><th className="num">Vente</th><th className="num">Marge</th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>{dateFr(o.createdAt)}</td>
                  <td>{p.kind === "source" ? o.targetDomain : o.sourceDomain}</td>
                  <td>{OFFER_LABEL[o.type]}</td>
                  <td>{ORDER_LABEL[o.status]}</td>
                  <td className="num">{eur(o.sellPrice)}</td>
                  <td className="num">{eur(o.sellPrice - o.buyPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h3 className="mt">Historique ({activities.length})</h3>
      {activities.length === 0 ? <p className="muted small">Aucune action pour l&apos;instant.</p> : (
        <ul className="timeline">
          {activities.map((a) => (
            <li key={a.id} className={`tl-${a.type}${a.status === "erreur" ? " tl-error" : ""}`}>
              <div className="small muted">{new Date(a.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} · {ACTIVITY_LABEL[a.type]}{a.to ? ` à ${a.to}` : ""}{a.status === "erreur" ? " — échec" : ""}</div>
              {a.subject && <div><b>{a.subject}</b></div>}
              {a.body && <details><summary className="small">{a.body.split("\n")[0].slice(0, 120)}</summary><pre className="mail-body">{a.body}</pre></details>}
              {a.error && <div className="error-text small">{a.error}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Composer({ prospect: p, configured, from }: { prospect: Prospect; configured: boolean | null; from?: string }) {
  const { crm, mutate } = useCrm();
  const templates = crm.templates.filter((t) => t.kind === "tous" || t.kind === p.kind);
  const firstContact = !crm.activities.some((a) => a.prospectId === p.id && a.type === "email" && a.status === "ok");
  const defaultTpl = templates.find((t) => (firstContact ? !/relance/i.test(t.name) : /relance/i.test(t.name))) ?? templates[0];
  const [tplId, setTplId] = useState(defaultTpl?.id ?? "");
  const tpl = crm.templates.find((t) => t.id === tplId);
  const [toInput, setTo] = useState<string | null>(null);
  const to = (toInput ?? p.email ?? "").trim();
  const [subject, setSubject] = useState(tpl ? renderTemplate(tpl.subject, p, crm.settings) : "");
  const [body, setBody] = useState(tpl ? renderTemplate(tpl.body, p, crm.settings) : "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  /** Origine du texte envoyé : modèle d'email ou agent IA (pour les statistiques de réponse). */
  const [origin, setOrigin] = useState<{ templateId?: string; ai?: Activity["ai"]; followUpDays?: number }>({ templateId: defaultTpl?.id });

  const fromAi = (d: AiDraft) => {
    setSubject(renderTemplate(d.subject, p, crm.settings));
    setBody(renderTemplate(d.body, p, crm.settings));
    setTplId("");
    setOrigin({ ai: { skill: d.skill, model: d.model, approach: d.approach }, followUpDays: d.followUpDays });
  };

  const apply = (id: string) => {
    setTplId(id);
    setOrigin({ templateId: id });
    const t = crm.templates.find((x) => x.id === id);
    if (t) { setSubject(renderTemplate(t.subject, p, crm.settings)); setBody(renderTemplate(t.body, p, crm.settings)); }
  };
  const fullText = crm.settings.optOut ? `${body.trimEnd()}\n\n--\n${crm.settings.optOut}` : body;
  const blocked = p.stage === "ne_plus_contacter";

  const record = (status: "ok" | "erreur", err?: string) =>
    mutate((d) => {
      const now = new Date().toISOString();
      const act: Activity = { id: uid("a"), prospectId: p.id, at: now, type: "email", subject, body: fullText, to, status, error: err, templateId: origin.templateId, ai: origin.ai };
      const followUp = origin.followUpDays ?? d.settings.followUpDays;
      if (status === "erreur") return { ...d, activities: [...d.activities, act] };
      return {
        ...d,
        activities: [...d.activities, act],
        prospects: d.prospects.map((x) =>
          x.id === p.id
            ? {
                ...x,
                email: x.email || to,
                stage: stageAfterEmail(x.stage),
                lastContactAt: now,
                nextActionAt: followUp > 0 ? addDays(now, followUp) : undefined,
                nextActionNote: followUp > 0 ? "Relancer" : undefined,
                updatedAt: now,
              }
            : x,
        ),
      };
    });

  const send = async () => {
    setError(null); setSent(null); setSending(true);
    try {
      const res = await fetch("/api/crm/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to, subject, text: fullText }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
      record("ok");
      const fu = origin.followUpDays ?? crm.settings.followUpDays;
      setSent(`Email envoyé à ${to}.${fu > 0 ? ` Relance prévue dans ${fu} jours.` : ""}`);
    } catch (e) {
      record("erreur", (e as Error).message);
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  /** Envoyé depuis une autre messagerie : on note seulement l'envoi. */
  const markSent = () => { record("ok"); setSent("Envoi noté. Relance planifiée."); };

  return (
    <div className="composer">
      {blocked && <ErrorBox error="Ce prospect a demandé à ne plus être contacté : envoi bloqué." />}
      {!blocked && <AiWriter p={p} onDraft={fromAi} />}
      <div className="form-grid">
        <Field label="Modèle">
          <select value={tplId} onChange={(e) => apply(e.target.value)}>
            {!tplId && <option value="">{origin.ai ? "Texte rédigé par l'agent IA" : "—"}</option>}
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        <Field label="À"><input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="contact@…" /></Field>
      </div>
      <Field label="Objet"><input value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
      <Field label="Message" hint={crm.settings.optOut ? `Ajouté en bas : « ${crm.settings.optOut} »` : undefined}>
        <textarea rows={12} className="mail-edit" value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <div className="actions">
        <button className="btn primary" disabled={!configured || sending || blocked || !to || !subject.trim() || !body.trim()} onClick={send}>
          {sending ? "Envoi…" : "Envoyer"}
        </button>
        <button className="btn ghost sm" disabled={blocked || !subject.trim()} onClick={markSent} title="Vous l'avez envoyé depuis votre messagerie : note l'envoi et planifie la relance">
          Noter comme envoyé
        </button>
        <button className="btn ghost sm" onClick={() => navigator.clipboard?.writeText(`${subject}\n\n${fullText}`)}>Copier</button>
        <span className="small muted">
          {configured === false ? "Envoi non configuré (variables SMTP sur Vercel) : utilisez « Copier » puis « Noter comme envoyé »." : from ? `Depuis ${from}` : ""}
        </span>
      </div>
      {sent && <div className="ok-text small">{sent}</div>}
      <ErrorBox error={error} />
    </div>
  );
}

function LogAction({ prospect: p }: { prospect: Prospect }) {
  const { crm, mutate } = useCrm();
  const [type, setType] = useState<ActivityType>("reponse");
  const [body, setBody] = useState("");
  const [next, setNext] = useState("");
  const add = () => {
    mutate((d) => {
      const now = new Date().toISOString();
      const prospects = d.prospects.map((x) => {
        if (x.id !== p.id) return x;
        const u: Prospect = { ...x, updatedAt: now };
        if (type === "appel") u.lastContactAt = now;
        if (type === "reponse" && (x.stage === "contacte" || x.stage === "relance" || x.stage === "a_contacter")) u.stage = "negociation";
        if (next) u.nextActionAt = new Date(`${next}T09:00:00`).toISOString();
        else if (type === "reponse") { u.nextActionAt = undefined; u.nextActionNote = undefined; }
        return u;
      });
      return { ...d, prospects, activities: [...d.activities, { id: uid("a"), prospectId: p.id, at: now, type, body: body.trim() || undefined }] };
    });
    setBody(""); setNext("");
  };
  return (
    <div className="composer">
      <div className="form-grid">
        <Field label="Action">
          <select value={type} onChange={(e) => setType(e.target.value as ActivityType)}>
            <option value="reponse">Réponse reçue</option>
            <option value="appel">Appel</option>
            <option value="note">Note</option>
          </select>
        </Field>
        <Field label="Prochaine action le (facultatif)"><input type="date" min={today()} value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      </div>
      <Field label="Détail" hint={type === "reponse" ? "Collez la réponse ou résumez-la (tarifs, conditions…). Le prospect passe « En négociation »." : undefined}>
        <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <div className="actions">
        <button className="btn primary" disabled={type === "note" && !body.trim()} onClick={add}>Enregistrer</button>
        {crm.settings && <span className="small muted">Les réponses aux emails arrivent dans votre messagerie : notez-les ici.</span>}
      </div>
    </div>
  );
}

function Offers({ domain }: { domain: string }) {
  const { crm, mutate } = useCrm();
  const offers = crm.offers.filter((o) => o.sourceDomain === domain);
  const [type, setType] = useState<OfferType>("article");
  const [price, setPrice] = useState("");
  const [dofollow, setDofollow] = useState(true);
  const [notes, setNotes] = useState("");
  const add = () => {
    const n = Number(price.replace(",", "."));
    if (!Number.isFinite(n) || n < 0) return;
    mutate((d) => ({
      ...d,
      offers: [...d.offers, { id: uid("o"), sourceDomain: domain, type, price: n, dofollow, notes: notes.trim() || undefined, updatedAt: new Date().toISOString() }],
    }));
    setPrice(""); setNotes("");
  };
  const remove = (o: Offer) => mutate((d) => ({ ...d, offers: d.offers.filter((x) => x.id !== o.id) }));
  return (
    <>
      <h3 className="mt">Tarifs de la source ({offers.length})</h3>
      {offers.length > 0 && (
        <table>
          <thead><tr><th>Format</th><th className="num">Prix</th><th>Dofollow</th><th>Conditions</th><th>Mis à jour</th><th /></tr></thead>
          <tbody>
            {offers.map((o) => (
              <tr key={o.id}>
                <td>{OFFER_LABEL[o.type]}</td>
                <td className="num">{eur(o.price)}</td>
                <td>{o.dofollow ? "oui" : "non"}</td>
                <td className="small">{o.notes}</td>
                <td>{dateFr(o.updatedAt)}</td>
                <td><button className="link small" onClick={() => remove(o)}>supprimer</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="form-grid mt-s">
        <Field label="Format">
          <select value={type} onChange={(e) => setType(e.target.value as OfferType)}>
            {(Object.keys(OFFER_LABEL) as OfferType[]).map((t) => <option key={t} value={t}>{OFFER_LABEL[t]}</option>)}
          </select>
        </Field>
        <Field label="Prix (€ HT)"><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="150" /></Field>
        <Field label="Conditions"><input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="mention sponsorisé, délai 7 j…" /></Field>
        <div className="field">
          <span className="field-label">&nbsp;</span>
          <div className="row tight">
            <label className="checkbox"><input type="checkbox" checked={dofollow} onChange={(e) => setDofollow(e.target.checked)} /> dofollow</label>
            <button className="btn sm" disabled={!price} onClick={add}>Ajouter le tarif</button>
          </div>
        </div>
      </div>
    </>
  );
}
