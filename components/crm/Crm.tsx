"use client";

import { useEffect, useMemo, useState } from "react";
import { useCrm } from "./CrmProvider";
import { ProspectDetail, ProspectList, StageBadge, dateFr, eur } from "./Prospects";
import { OrderList, type OrderDraft } from "./Orders";
import { SiteRequests } from "./SiteRequests";
import { ErrorBox, Field, Stat } from "../ui";
import { fmt } from "@/lib/client";
import { marketLabel } from "@/lib/markets";
import { useStore } from "../store";
import { ORDER_LABEL, REALIZED, STAGES, crmStats, emailPerformance, isOpen, today, uid, type PerfRow, type ProspectKind, type Template } from "@/lib/crm";
import {
  AI_MODELS, DEFAULT_EFFORT, DEFAULT_MODEL, EFFORT_LABEL, PROVIDER_ENV, PROVIDER_LABEL, SKILLS, SKILL_LABEL, modelLabel, parseModelKey,
  type AiEffort, type AiProvider,
} from "@/lib/ai/models";
import { useAiProviders } from "./Agent";

type Tab = "dashboard" | "requests" | "todo" | "prospects" | "orders" | "settings";

export default function Crm() {
  const { crm, ready, save, reload, overwrite, runId } = useCrm();
  const { state: project } = useStore();
  const [tab, setTab] = useState<Tab>("dashboard");
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<OrderDraft | null>(null);
  const [newRequests, setNewRequests] = useState(0);
  useEffect(() => {
    fetch("/api/inbox", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setNewRequests(j.requests.filter((x: { status: string }) => x.status === "nouvelle").length)).catch(() => {});
  }, []);
  const stats = useMemo(() => crmStats(crm), [crm]);
  // Changement de projet : la fiche ouverte appartenait à l'autre projet.
  useEffect(() => { setOpenId(null); setDraft(null); }, [runId]);

  const open = (id: string) => { setOpenId(id); setTab("prospects"); window.scrollTo(0, 0); };
  const openByDomain = (domain: string, kind: ProspectKind) => {
    const p = crm.prospects.find((x) => x.domain === domain && x.kind === kind);
    if (p) open(p.id);
  };
  const newOrder = (target?: string, source?: string) => { setDraft({ target, source }); setTab("orders"); window.scrollTo(0, 0); };

  if (!ready) return <p className="muted">Chargement du CRM…</p>;

  const todoCount = stats.overdue + stats.dueToday;

  return (
    <section>
      <header className="step-header">
        <div className="step-kicker">Activité commerciale</div>
        <h1>CRM · {project.niche || "projet sans nom"} <span className="muted small">{marketLabel(project.locationCode, project.languageCode)}</span></h1>
        <div className="step-intro">
          Prospection des sources (sites qui publient) et des cibles (clients), relances, tarifs, commandes et chiffre d&apos;affaires
          du projet ouvert. Chaque projet a son propre CRM ; les réglages et modèles d&apos;emails sont communs.
          <span className="small muted"> · {saveLabel(save)}</span>
        </div>
      </header>

      {save.status === "conflit" && (
        <div className="card notice">
          Le CRM a été modifié dans un autre onglet ou navigateur depuis son chargement. Vos dernières modifications ne sont pas enregistrées dans le cloud.
          <div className="actions">
            <button className="btn sm" onClick={reload}>Recharger la version du cloud</button>
            <button className="btn ghost sm danger" onClick={overwrite}>Garder ma version (écraser)</button>
          </div>
        </div>
      )}
      {save.status === "erreur" && <ErrorBox error={save.error ?? "Erreur d'enregistrement."} />}

      <div className="tabs crm-tabs">
        <button className={tab === "dashboard" ? "on" : ""} onClick={() => setTab("dashboard")}>Tableau de bord</button>
        <button className={tab === "requests" ? "on" : ""} onClick={() => setTab("requests")}>Demandes du site{newRequests ? ` (${newRequests} nouvelle${newRequests > 1 ? "s" : ""})` : ""}</button>
        <button className={tab === "todo" ? "on" : ""} onClick={() => setTab("todo")}>À faire{todoCount ? ` (${todoCount})` : ""}</button>
        <button className={tab === "prospects" ? "on" : ""} onClick={() => { setTab("prospects"); setOpenId(null); }}>Prospects ({crm.prospects.length})</button>
        <button className={tab === "orders" ? "on" : ""} onClick={() => setTab("orders")}>Commandes ({crm.orders.length})</button>
        <button className={tab === "settings" ? "on" : ""} onClick={() => setTab("settings")}>Modèles et réglages</button>
      </div>

      {tab === "dashboard" && <Dashboard onTab={setTab} />}
      {tab === "requests" && <SiteRequests onCount={setNewRequests} />}
      {tab === "todo" && <Todo onOpen={open} />}
      {tab === "prospects" && (openId
        ? <ProspectDetail id={openId} onClose={() => setOpenId(null)} onNewOrder={newOrder} />
        : <ProspectList onOpen={open} />)}
      {tab === "orders" && <OrderList draft={draft} onDraftDone={() => setDraft(null)} onOpenProspect={openByDomain} />}
      {tab === "settings" && <Settings />}
    </section>
  );
}

function saveLabel(s: ReturnType<typeof useCrm>["save"]) {
  switch (s.status) {
    case "ok": return s.savedAt ? `✓ enregistré dans le cloud à ${new Date(s.savedAt).toLocaleTimeString("fr-FR")}` : "✓ synchronisé avec le cloud";
    case "enregistrement": return "enregistrement…";
    case "local": return "gardé dans ce navigateur (cloud désactivé)";
    case "conflit": return "conflit de version";
    case "erreur": return "✕ non enregistré dans le cloud";
    default: return "chargement…";
  }
}

// ---------------------------------------------------------------------------

function Dashboard({ onTab }: { onTab: (t: Tab) => void }) {
  const { crm } = useCrm();
  const s = useMemo(() => crmStats(crm), [crm]);
  const replyRate = s.contacted ? Math.round((s.replied / s.contacted) * 100) : null;
  const maxRevenue = Math.max(1, ...s.months.map((m) => m.revenue));

  return (
    <>
      <div className="card">
        <h2>Activité</h2>
        <div className="stats">
          <Stat label="Relances en retard" value={<span className={s.overdue ? "error-text" : undefined}>{fmt.int(s.overdue)}</span>} />
          <Stat label="À faire aujourd'hui" value={fmt.int(s.dueToday)} />
          <Stat label="Emails envoyés (30 j)" value={fmt.int(s.emails30)} />
          <Stat label="Prospects contactés" value={fmt.int(s.contacted)} />
          <Stat label="Taux de réponse" value={replyRate == null ? "–" : `${replyRate} %`} />
        </div>
        <div className="stats">
          <Stat label="Chiffre d'affaires réalisé" value={eur(s.revenue)} />
          <Stat label="Marge réalisée" value={eur(s.marginTotal)} />
          <Stat label="Commandes en cours" value={fmt.int(s.ordersOpen)} />
          <Stat label="Montant en cours (devis → rédaction)" value={eur(s.pipelineValue)} />
        </div>
        {s.overdue + s.dueToday > 0 && <button className="btn sm" onClick={() => onTab("todo")}>Voir les actions à faire →</button>}
      </div>

      <div className="grid-2">
        {(["source", "cible"] as ProspectKind[]).map((k) => {
          const total = Object.values(s.byStage[k]).reduce((a, b) => a + b, 0);
          return (
            <div className="card" key={k}>
              <h2>{k === "source" ? "Sources (vendeurs)" : "Cibles (acheteurs)"} · {fmt.int(total)}</h2>
              <table className="funnel">
                <tbody>
                  {STAGES.map((st) => {
                    const n = s.byStage[k][st.id];
                    return (
                      <tr key={st.id}>
                        <td><StageBadge stage={st.id} /></td>
                        <td className="num">{fmt.int(n)}</td>
                        <td className="bar-cell"><div className={`bar st-${st.id}`} style={{ width: total ? `${(n / total) * 100}%` : 0 }} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>

      <div className="card">
        <h2>Par mois</h2>
        <table>
          <thead><tr><th>Mois</th><th className="num">Emails envoyés</th><th className="num">Commandes réalisées</th><th className="num">Chiffre d&apos;affaires</th><th className="num">Marge</th><th /></tr></thead>
          <tbody>
            {s.months.map((m) => (
              <tr key={m.month}>
                <td>{new Date(`${m.month}-01T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}</td>
                <td className="num">{fmt.int(m.emails)}</td>
                <td className="num">{fmt.int(m.orders)}</td>
                <td className="num">{eur(m.revenue)}</td>
                <td className="num">{eur(m.margin)}</td>
                <td className="bar-cell"><div className="bar" style={{ width: `${(m.revenue / maxRevenue) * 100}%` }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">Chiffre d&apos;affaires et marge : commandes au statut {REALIZED.map((r) => ORDER_LABEL[r]).join(", ")}, au mois de publication.</p>
      </div>

      <Performance />
    </>
  );
}

function PerfTable({ title, rows }: { title: string; rows: PerfRow[] }) {
  return (
    <div>
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="small muted">Aucun email envoyé.</p> : (
        <table>
          <thead><tr><th /><th className="num">Envoyés</th><th className="num">Réponses</th><th className="num">Taux</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>{r.label}</td>
                <td className="num">{fmt.int(r.sent)}</td>
                <td className="num">{fmt.int(r.replied)}</td>
                <td className="num">{r.rate == null ? "–" : `${Math.round(r.rate * 100)} %`}{r.sent < 20 && <span className="muted small" title="Moins de 20 envois : taux peu fiable"> *</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Taux de réponse par origine du texte, par modèle IA et par approche d'objet (tests A/B). */
function Performance() {
  const { crm } = useCrm();
  const tplName = new Map(crm.templates.map((t) => [t.id, t.name]));
  const byOrigin = useMemo(() => emailPerformance(crm, (a) =>
    a.ai ? { key: `ai|${a.ai.skill}`, label: `Agent IA · ${SKILL_LABEL[a.ai.skill]}` }
      : a.templateId ? { key: `tpl|${a.templateId}`, label: `Modèle · ${tplName.get(a.templateId) ?? "supprimé"}` }
      : { key: "autre", label: "Autre / non suivi" }), [crm]); // eslint-disable-line react-hooks/exhaustive-deps
  const byModel = useMemo(() => emailPerformance(crm, (a) =>
    a.ai ? { key: a.ai.model, label: modelLabel(a.ai.model) } : { key: "aucun", label: "Sans IA" }), [crm]);
  const byApproach = useMemo(() => emailPerformance(crm, (a) =>
    a.ai?.approach ? { key: a.ai.approach.toLowerCase(), label: a.ai.approach } : { key: "-", label: "Sans approche notée" }), [crm]);
  return (
    <div className="card">
      <h2>Performance des emails</h2>
      <p className="small muted">
        Un email compte comme « répondu » si une réponse est notée après lui et avant l&apos;email suivant (onglet « Noter une action » de la fiche).
        Le taux d&apos;ouverture n&apos;est pas mesuré : il faudrait un pixel espion dans des emails HTML, ce qui exige le consentement des
        destinataires (CNIL) et dégrade la délivrabilité ; le taux de réponse est l&apos;indicateur fiable en prospection.
        {crm.aiUsage ? ` · Agent IA : ${fmt.int(crm.aiUsage.calls)} appels, ${crm.aiUsage.costUsd.toFixed(2).replace(".", ",")} $ dépensés.` : ""}
      </p>
      <div className="grid-3">
        <PerfTable title="Par origine du texte" rows={byOrigin} />
        <PerfTable title="Par modèle IA" rows={byModel} />
        <PerfTable title="Par approche de l'objet" rows={byApproach} />
      </div>
    </div>
  );
}

function Todo({ onOpen }: { onOpen: (id: string) => void }) {
  const { crm } = useCrm();
  const day = today();
  const due = crm.prospects
    .filter((p) => isOpen(p.stage) && p.nextActionAt && p.nextActionAt.slice(0, 10) <= day)
    .sort((a, b) => a.nextActionAt!.localeCompare(b.nextActionAt!));
  const upcoming = crm.prospects
    .filter((p) => isOpen(p.stage) && p.nextActionAt && p.nextActionAt.slice(0, 10) > day)
    .sort((a, b) => a.nextActionAt!.localeCompare(b.nextActionAt!))
    .slice(0, 20);
  const neverContacted = crm.prospects.filter((p) => p.stage === "a_contacter" && !p.nextActionAt);
  const noEmail = neverContacted.filter((p) => !p.email).length;
  const ordersToFollow = crm.orders.filter((o) => ["commande", "redaction", "publie", "facture"].includes(o.status));

  const list = (rows: typeof due, late = false) => (
    <table>
      <thead><tr><th>Date</th><th>Prospect</th><th>Type</th><th>Étape</th><th>Action</th><th>Dernier contact</th></tr></thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id}>
            <td className={late && p.nextActionAt!.slice(0, 10) < day ? "error-text" : undefined}>{dateFr(p.nextActionAt)}</td>
            <td><button className="link" onClick={() => onOpen(p.id)}><b>{p.domain}</b></button></td>
            <td>{p.kind === "source" ? "Source" : "Cible"}</td>
            <td><StageBadge stage={p.stage} /></td>
            <td>{p.nextActionNote || "–"}</td>
            <td>{dateFr(p.lastContactAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <>
      <div className="card">
        <h2>À faire aujourd&apos;hui et en retard ({due.length})</h2>
        {due.length ? list(due, true) : <p className="muted">Rien en retard. 👍</p>}
      </div>
      <div className="card">
        <h2>Premiers contacts à faire ({neverContacted.length})</h2>
        <p className="small muted">
          Prospects « À contacter » sans date d&apos;action.{noEmail ? ` ${noEmail} n'ont pas encore d'email : cherchez-le sur leur page contact ou leurs mentions légales.` : ""}
        </p>
        {neverContacted.length > 0 && list(neverContacted.slice(0, 30))}
        {neverContacted.length > 30 && <p className="small muted">… et {neverContacted.length - 30} autres (onglet Prospects).</p>}
      </div>
      {upcoming.length > 0 && <div className="card"><h2>Prochaines actions</h2>{list(upcoming)}</div>}
      {ordersToFollow.length > 0 && (
        <div className="card">
          <h2>Commandes à suivre ({ordersToFollow.length})</h2>
          <table>
            <thead><tr><th>Date</th><th>Source → cible</th><th>Statut</th><th className="num">Vente</th><th>À faire</th></tr></thead>
            <tbody>
              {ordersToFollow.map((o) => (
                <tr key={o.id}>
                  <td>{dateFr(o.createdAt)}</td>
                  <td>{o.sourceDomain} → {o.targetDomain}</td>
                  <td>{ORDER_LABEL[o.status]}</td>
                  <td className="num">{eur(o.sellPrice)}</td>
                  <td className="small">{o.status === "commande" || o.status === "redaction" ? "Obtenir la publication" : o.status === "publie" ? (o.publishedUrl ? "Facturer le client" : "Noter l'URL publiée et facturer") : "Encaisser"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Settings() {
  const { crm, mutate, mail } = useCrm();
  const st = crm.settings;
  const setSettings = (patch: Partial<typeof st>) => mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  const setTemplate = (id: string, patch: Partial<Template>) =>
    mutate((d) => ({ ...d, templates: d.templates.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));

  return (
    <>
      <div className="card">
        <h2>Envoi des emails</h2>
        {mail.configured ? (
          <p className="small"><span className="ok-text">✓ Configuré</span> · expéditeur : <code>{mail.from}</code></p>
        ) : (
          <p className="small">
            <span className="error-text">Non configuré.</span> Ajoutez sur Vercel les variables <code>SMTP_HOST</code>, <code>SMTP_PORT</code>,{" "}
            <code>SMTP_USER</code>, <code>SMTP_PASSWORD</code> et <code>MAIL_FROM</code> (voir le README), puis redéployez.
            En attendant, « Copier » + « Noter comme envoyé » permet d&apos;envoyer depuis votre messagerie.
          </p>
        )}
        <div className="form-grid">
          <Field label="Votre nom (signature)"><input value={st.fromName} onChange={(e) => setSettings({ fromName: e.target.value })} /></Field>
          <Field label="Relance après (jours)" hint="Date de prochaine action fixée après chaque email.">
            <input type="number" min={1} max={60} value={st.followUpDays} onChange={(e) => setSettings({ followUpDays: Math.max(1, +e.target.value || 5) })} />
          </Field>
        </div>
        <Field label="Signature" hint="Insérée à la place de {{signature}}.">
          <textarea rows={3} value={st.signature} onChange={(e) => setSettings({ signature: e.target.value })} />
        </Field>
        <Field label="Mention de désinscription" hint="Ajoutée en bas de chaque email (obligatoire en prospection). Un prospect qui demande STOP passe en « Ne plus contacter ».">
          <input value={st.optOut} onChange={(e) => setSettings({ optOut: e.target.value })} />
        </Field>
      </div>

      <AiSettings />

      <div className="card">
        <div className="actions">
          <h2 className="grow">Modèles d&apos;email ({crm.templates.length})</h2>
          <button className="btn sm" onClick={() => mutate((d) => ({ ...d, templates: [...d.templates, { id: uid("tpl"), name: "Nouveau modèle", kind: "tous", subject: "", body: "Bonjour{{ contact}},\n\n\n\n{{signature}}" }] }))}>
            + Modèle
          </button>
        </div>
        <p className="small muted">
          Variables : <code>{"{{domaine}}"}</code>, <code>{"{{contact}}"}</code> (<code>{"{{ contact}}"}</code> ajoute une espace devant s&apos;il est connu),{" "}
          <code>{"{{niche}}"}</code>, <code>{"{{liés}}"}</code> (cibles d&apos;une source, ou sources d&apos;une cible), <code>{"{{signature}}"}</code>.
          Un modèle dont le nom contient « relance » est proposé pour les prospects déjà contactés.
        </p>
        {crm.templates.map((t) => (
          <details key={t.id} className="template">
            <summary><b>{t.name}</b> <span className="muted small">· {t.kind === "tous" ? "tous" : t.kind === "source" ? "sources" : "cibles"}</span></summary>
            <div className="form-grid">
              <Field label="Nom"><input value={t.name} onChange={(e) => setTemplate(t.id, { name: e.target.value })} /></Field>
              <Field label="Pour">
                <select value={t.kind} onChange={(e) => setTemplate(t.id, { kind: e.target.value as Template["kind"] })}>
                  <option value="tous">Tous</option>
                  <option value="source">Sources</option>
                  <option value="cible">Cibles</option>
                </select>
              </Field>
            </div>
            <Field label="Objet"><input value={t.subject} onChange={(e) => setTemplate(t.id, { subject: e.target.value })} /></Field>
            <Field label="Message"><textarea rows={10} className="mail-edit" value={t.body} onChange={(e) => setTemplate(t.id, { body: e.target.value })} /></Field>
            <button className="btn ghost sm danger" onClick={() => confirm(`Supprimer le modèle « ${t.name} » ?`) && mutate((d) => ({ ...d, templates: d.templates.filter((x) => x.id !== t.id) }))}>
              Supprimer le modèle
            </button>
          </details>
        ))}
      </div>
    </>
  );
}

function AiSettings() {
  const { crm, mutate } = useCrm();
  const status = useAiProviders();
  const model = crm.settings.aiModel ?? DEFAULT_MODEL;
  const effort = crm.settings.aiEffort ?? DEFAULT_EFFORT;
  const set = (patch: { aiModel?: string; aiEffort?: AiEffort }) => mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  const [live, setLive] = useState<Partial<Record<AiProvider, { id: string; label?: string }[]>>>({});
  const [listErr, setListErr] = useState<string | null>(null);
  const [loading, setLoading] = useState<AiProvider | null>(null);
  const [custom, setCustom] = useState("");
  const [customProvider, setCustomProvider] = useState<AiProvider>("gemini");
  const providers = Object.keys(PROVIDER_LABEL) as AiProvider[];

  const list = async (p: AiProvider) => {
    setLoading(p); setListErr(null);
    try {
      const r = await fetch(`/api/ai?models=${p}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      setLive((l) => ({ ...l, [p]: j.models }));
    } catch (e) { setListErr((e as Error).message); } finally { setLoading(null); }
  };

  /** Options du sélecteur : modèles proposés, modèles listés par l'API, modèle actuel s'il est saisi à la main. */
  const options = (p: AiProvider) => {
    const keys = new Map<string, string>();
    AI_MODELS.filter((m) => m.provider === p).forEach((m) => keys.set(m.key, m.label));
    (live[p] ?? []).forEach((m) => { const k = `${p}:${m.id}`; if (!keys.has(k)) keys.set(k, m.label && m.label !== m.id ? `${m.id} (${m.label})` : m.id); });
    if (parseModelKey(model)?.provider === p && !keys.has(model)) keys.set(model, modelLabel(model));
    return [...keys];
  };

  return (
    <div className="card">
      <h2>Agent IA (arguments et rédaction)</h2>
      <p className="small">
        {providers.map((p) => (
          <span key={p} className="mr">
            {PROVIDER_LABEL[p]} : {status == null ? "…" : status.providers[p] ? <span className="ok-text">✓ clé configurée</span> : <span className="error-text">clé absente (<code>{PROVIDER_ENV[p]}</code>)</span>}
            {status?.providers[p] && <> · <button className="link" disabled={loading === p} onClick={() => list(p)}>{loading === p ? "…" : "lister les modèles disponibles"}</button></>}
            {" "}
          </span>
        ))}
      </p>
      {status && !status.configured && (
        <p className="small muted">
          Gemini : créez une clé sur aistudio.google.com (Get API key) et activez la facturation du projet. DeepSeek : créez une clé sur
          platform.deepseek.com (API keys) et créditez le compte. Ajoutez-les sur Vercel dans <code>GEMINI_API_KEY</code> et/ou
          <code> DEEPSEEK_API_KEY</code>, puis redéployez.
        </p>
      )}
      <ErrorBox error={listErr} />
      <div className="form-grid">
        <Field label="Modèle">
          <select value={model} onChange={(e) => set({ aiModel: e.target.value })}>
            {providers.map((p) => (
              <optgroup key={p} label={PROVIDER_LABEL[p] + (status && !status.providers[p] ? " (clé absente)" : "")}>
                {options(p).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label="Effort de réflexion">
          <select value={effort} onChange={(e) => set({ aiEffort: e.target.value as AiEffort })}>
            {(Object.keys(EFFORT_LABEL) as AiEffort[]).map((k) => <option key={k} value={k}>{EFFORT_LABEL[k]}</option>)}
          </select>
        </Field>
        <Field label="Autre modèle (identifiant exact)" hint="Pour un modèle plus récent que ceux proposés.">
          <div className="actions">
            <select value={customProvider} onChange={(e) => setCustomProvider(e.target.value as AiProvider)}>
              {providers.map((p) => <option key={p} value={p}>{PROVIDER_LABEL[p]}</option>)}
            </select>
            <input className="grow" value={custom} onChange={(e) => setCustom(e.target.value.trim())} placeholder="ex. gemini-3.5-pro" />
            <button className="btn sm" disabled={!parseModelKey(`${customProvider}:${custom}`)} onClick={() => { set({ aiModel: `${customProvider}:${custom}` }); setCustom(""); }}>Utiliser</button>
          </div>
        </Field>
      </div>
      <table className="small">
        <thead><tr><th>Modèle proposé</th><th className="num">Entrée $/M tokens</th><th className="num">Sortie $/M tokens</th><th className="num">≈ coût par email</th><th>Usage conseillé</th></tr></thead>
        <tbody>
          {AI_MODELS.map((m) => (
            <tr key={m.key} className={m.key === model ? "on-row" : undefined}>
              <td>{m.label} <span className="muted">· <code>{m.id}</code></span></td>
              <td className="num">{m.input ?? "?"}</td>
              <td className="num">{m.output ?? "?"}</td>
              {/* ≈ 6 000 tokens de dossier et d'instructions + 2 500 tokens de réflexion et de réponse. */}
              <td className="num">{m.input != null && m.output != null ? `${((6000 * m.input + 2500 * m.output) / 1e6).toFixed(3).replace(".", ",")} $` : "?"}</td>
              <td>{m.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">
        Prix indicatifs, à vérifier sur les pages tarifs de Google et de DeepSeek (ils changent souvent ; « ? » = non vérifié).
        Les modèles « preview » de Gemini peuvent être retirés : utilisez « lister les modèles disponibles » en cas d&apos;erreur « modèle introuvable ».
      </p>
      <p className="small muted">
        <b>Données envoyées.</b> Le dossier du prospect (domaine, métriques, historique des échanges, notes, nom du contact) part chez le
        fournisseur à chaque appel. DeepSeek traite les données en Chine (transfert hors UE au sens du RGPD) : évitez d&apos;y mettre des
        données personnelles sensibles dans les notes. Avec Gemini, utilisez une clé d&apos;un projet avec facturation activée : en
        version gratuite, Google peut utiliser les contenus pour améliorer ses produits.
      </p>
      <p className="small muted">
        Skills de l&apos;agent (fichiers <code>ai/skills/*.md</code> du dépôt, modifiables) : {SKILLS.map((s) => s.label).join(" · ")}.
      </p>
    </div>
  );
}
