"use client";

import { useEffect, useState } from "react";
import { useCrm } from "./CrmProvider";
import { useStore, type State } from "../store";
import { ErrorBox, Field, Stat } from "../ui";
import { kv } from "@/lib/idb";
import { fmt } from "@/lib/client";
import { buildDossier } from "@/lib/ai/dossier";
import {
  DEFAULT_EFFORT, DEFAULT_MODEL, SKILLS, SKILL_LABEL, modelLabel,
  type AnalysisResult, type EmailResult, type SkillId,
} from "@/lib/ai/models";
import { prospectMetrics, type Prospect } from "@/lib/crm";
import { dateFr, eur } from "./Prospects";

// ---------------------------------------------------------------------------
// Accès à l'agent

export interface AiStatus { configured: boolean; providers: Record<string, boolean> }
let statusCache: Promise<AiStatus> | null = null;

export function useAiProviders() {
  const [status, setStatus] = useState<AiStatus | null>(null);
  useEffect(() => {
    statusCache ??= fetch("/api/ai").then((r) => r.json()).catch(() => ({ configured: false, providers: {} }));
    statusCache.then((s) => setStatus({ configured: Boolean(s.configured), providers: s.providers ?? {} }));
  }, []);
  return status;
}

export function useAiStatus() {
  const s = useAiProviders();
  return s ? s.configured : null;
}

/** Projet de collecte d'où vient le prospect : le projet ouvert, sinon celui gardé dans ce navigateur. */
export function useProject(runId?: string): State | null | undefined {
  const { state } = useStore();
  const [loaded, setLoaded] = useState<State | null | undefined>(undefined);
  const current = runId && state.runId === runId ? state : null;
  useEffect(() => {
    if (!runId || current) return;
    let alive = true;
    kv.get<State>(`project:${runId}`).then((s) => alive && setLoaded(s ?? null)).catch(() => alive && setLoaded(null));
    return () => { alive = false; };
  }, [runId, current]);
  if (!runId) return null;
  return current ?? loaded;
}

export interface AiResponse<T> { skill: SkillId; model: string; result: T; costUsd: number | null }

export function useAgent() {
  const { crm, mutate } = useCrm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const model = crm.settings.aiModel ?? DEFAULT_MODEL;
  const effort = crm.settings.aiEffort ?? DEFAULT_EFFORT;

  async function run<T>(skill: SkillId, p: Prospect, project: State | null, opts: { consigne?: string; reponse?: string } = {}): Promise<AiResponse<T> | null> {
    setBusy(true); setError(null);
    try {
      const dossier = buildDossier(p, crm, project, skill, { reponse: opts.reponse });
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skill, model, effort, dossier, consigne: opts.consigne }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
      mutate((d) => ({ ...d, aiUsage: { calls: (d.aiUsage?.calls ?? 0) + 1, costUsd: (d.aiUsage?.costUsd ?? 0) + (j.costUsd ?? 0) } }));
      return j as AiResponse<T>;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, error, model, effort };
}

const usd = (n?: number | null) => (n == null ? "" : n < 0.01 ? "< 0,01 $" : `${n.toFixed(2).replace(".", ",")} $`);

// ---------------------------------------------------------------------------
// Fiche prospect : métriques et arguments commerciaux

export function ProspectInsights({ p }: { p: Prospect }) {
  const { crm, mutate } = useCrm();
  const project = useProject(p.runId);
  const configured = useAiStatus();
  const { run, busy, error, model } = useAgent();
  const [consigne, setConsigne] = useState("");
  const m = prospectMetrics(crm, p);
  const a = p.analysis?.result;

  // Quelques données de collecte affichées directement.
  const pairsHere = project ? project.pairs.filter((x) => (p.kind === "cible" ? x.target : x.source) === p.domain) : [];
  const comp = project?.competitors.find((c) => c.domain === p.domain);

  const analyse = async () => {
    const r = await run<AnalysisResult>("analyse", p, project ?? null, { consigne });
    if (r) {
      mutate((d) => ({
        ...d,
        prospects: d.prospects.map((x) => (x.id === p.id ? { ...x, analysis: { at: new Date().toISOString(), model: r.model, costUsd: r.costUsd, result: r.result } } : x)),
      }));
    }
  };

  return (
    <div className="insights">
      <h3 className="mt">Métriques</h3>
      <div className="stats">
        <Stat label="Emails envoyés" value={fmt.int(m.emails)} />
        <Stat label="Relances" value={fmt.int(m.relances)} />
        <Stat label="Réponses" value={fmt.int(m.replies)} />
        <Stat label="Délai 1re réponse" value={m.replyDelayDays == null ? "–" : `${m.replyDelayDays} j`} />
        <Stat label="Dernier contact" value={m.daysSinceContact == null ? "–" : `il y a ${m.daysSinceContact} j`} />
        <Stat label="Score IA" value={a ? <span className={`score s-${a.score >= 70 ? "hi" : a.score >= 40 ? "mid" : "lo"}`}>{a.score}/100</span> : "–"} />
      </div>
      <div className="stats">
        {p.kind === "cible" ? (
          <>
            <Stat label="Sources disponibles (couples)" value={project ? fmt.int(pairsHere.length) : "–"} />
            <Stat label="Sources liées à 3+ concurrents" value={project ? fmt.int(pairsHere.filter((x) => x.peersCount >= 3).length) : "–"} />
          </>
        ) : (
          <>
            <Stat label="Cibles possibles" value={project ? fmt.int(new Set(pairsHere.map((x) => x.target)).size) : fmt.int(p.related?.length ?? 0)} />
            <Stat label="Format observé" value={<span className="small">{p.format ?? "–"}</span>} />
          </>
        )}
        <Stat label="Trafic estimé" value={fmt.int(p.traffic ?? comp?.totalEtv ?? undefined)} />
        <Stat label="Rank" value={p.rank ?? comp?.rank ?? "–"} />
        <Stat label="Commandes" value={m.orders ? `${m.orders} · ${eur(m.revenue)}` : "–"} />
      </div>
      {project === null && p.runId && <p className="small muted">Le projet de collecte de ce prospect n&apos;est pas dans ce navigateur : ouvrez-le depuis l&apos;Historique pour enrichir le dossier de l&apos;agent.</p>}
      {!p.runId && <p className="small muted">Prospect ajouté à la main : l&apos;agent n&apos;aura que les données du CRM (notes, historique, tarifs).</p>}

      <div className="actions mt">
        <h3 className="grow">Arguments commerciaux</h3>
        {p.analysis && <span className="small muted">{dateFr(p.analysis.at)} · {modelLabel(p.analysis.model)} {usd(p.analysis.costUsd)}</span>}
      </div>
      {configured === false ? (
        <p className="small">
          <span className="error-text">Agent IA non configuré.</span> Ajoutez <code>GEMINI_API_KEY</code> ou <code>DEEPSEEK_API_KEY</code> sur Vercel
          puis redéployez (CRM → Modèles et réglages).
        </p>
      ) : (
        <div className="actions">
          <input className="grow" value={consigne} onChange={(e) => setConsigne(e.target.value)} placeholder="Consigne facultative (ex. : insister sur le local, client haut de gamme…)" />
          <button className="btn primary" disabled={busy || configured == null || project === undefined || p.stage === "ne_plus_contacter"} onClick={analyse}>
            {busy ? "Analyse…" : a ? "Refaire l'analyse" : "Analyser le prospect"}
          </button>
          <span className="small muted">{modelLabel(model)}</span>
        </div>
      )}
      <ErrorBox error={error} />

      {a && (
        <div className="analysis">
          <p><b>{a.synthese}</b></p>
          <p className="small"><span className="muted">Profil :</span> {a.profil}</p>
          <p><span className="muted small">Angle principal :</span> {a.angle}</p>
          <table>
            <thead><tr><th>Argument</th><th>Preuve (données)</th><th>Bénéfice pour le prospect</th></tr></thead>
            <tbody>{a.arguments.map((x, i) => <tr key={i}><td><b>{x.titre}</b></td><td className="small">{x.preuve}</td><td className="small">{x.benefice}</td></tr>)}</tbody>
          </table>
          <div className="grid-2 mt-s">
            <div>
              <div className="side-label">Accroches</div>
              <ul className="small">{a.accroches.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
            <div>
              <div className="side-label">Objections probables</div>
              <ul className="small">{a.objections.map((x, i) => <li key={i}><b>{x.objection}</b> — {x.reponse}</li>)}</ul>
            </div>
          </div>
          <p className="small"><span className="muted">Offre recommandée :</span> {a.offre_recommandee}</p>
          <p className="small"><span className="muted">Score {a.score}/100 :</span> {a.justification_score}</p>
          {a.donnees_manquantes.length > 0 && <p className="small warn-text">À compléter : {a.donnees_manquantes.join(" · ")}</p>}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rédaction d'un email par l'agent (dans le compositeur)

export interface AiDraft {
  subject: string;
  body: string;
  skill: SkillId;
  model: string;
  approach?: string;
  followUpDays: number;
}

/** Skill adapté à la situation : réponse reçue → réponse ; déjà écrit → relance ; sinon premier contact. */
export function suggestedSkill(crmActs: { type: string; at: string; status?: string }[]): SkillId {
  const emails = crmActs.filter((a) => a.type === "email" && a.status !== "erreur");
  const replies = crmActs.filter((a) => a.type === "reponse");
  const lastEmail = emails.map((a) => a.at).sort().pop();
  const lastReply = replies.map((a) => a.at).sort().pop();
  if (lastReply && (!lastEmail || lastReply > lastEmail)) return "reponse";
  return emails.length ? "relance" : "premier-contact";
}

export function AiWriter({ p, onDraft }: { p: Prospect; onDraft: (d: AiDraft) => void }) {
  const { crm } = useCrm();
  const project = useProject(p.runId);
  const configured = useAiStatus();
  const { run, busy, error, model } = useAgent();
  const acts = crm.activities.filter((a) => a.prospectId === p.id);
  const [skill, setSkill] = useState<SkillId>(() => suggestedSkill(acts));
  const lastReply = acts.filter((a) => a.type === "reponse").sort((a, b) => a.at.localeCompare(b.at)).pop();
  const [reponse, setReponse] = useState(lastReply?.body ?? "");
  const [consigne, setConsigne] = useState("");
  const [result, setResult] = useState<{ r: EmailResult; model: string; cost: number | null } | null>(null);
  const [pick, setPick] = useState(0);

  if (configured === false) return <p className="small muted">Rédaction par l&apos;IA : ajoutez <code>GEMINI_API_KEY</code> ou <code>DEEPSEEK_API_KEY</code> sur Vercel.</p>;

  const draft = (r: EmailResult, mdl: string, i: number) =>
    onDraft({ subject: r.objets[i]?.objet ?? "", body: r.corps, skill, model: mdl, approach: r.objets[i]?.approche, followUpDays: r.relance_dans_jours });

  const write = async () => {
    const r = await run<EmailResult>(skill, p, project ?? null, { consigne, reponse: skill === "reponse" ? reponse : undefined });
    if (r) { setResult({ r: r.result, model: r.model, cost: r.costUsd }); setPick(0); draft(r.result, r.model, 0); }
  };

  return (
    <div className="ai-writer">
      <div className="form-grid">
        <Field label="Rédiger avec l'agent IA">
          <select value={skill} onChange={(e) => setSkill(e.target.value as SkillId)}>
            {SKILLS.filter((s) => s.id !== "analyse").map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Consigne (facultatif)">
          <input value={consigne} onChange={(e) => setConsigne(e.target.value)} placeholder="Plus court, proposer un appel, mentionner…" />
        </Field>
      </div>
      {skill === "reponse" && (
        <Field label="Réponse du prospect" hint="Collez sa réponse (pré-remplie avec la dernière réponse notée).">
          <textarea rows={4} value={reponse} onChange={(e) => setReponse(e.target.value)} />
        </Field>
      )}
      <div className="actions">
        <button className="btn" disabled={busy || configured == null || project === undefined || (skill === "reponse" && !reponse.trim())} onClick={write}>
          {busy ? "Rédaction…" : result ? "Proposer une autre version" : `✦ Rédiger (${SKILL_LABEL[skill].toLowerCase()})`}
        </button>
        <span className="small muted">
          {modelLabel(model)}
          {!p.analysis && " · conseil : lancez d'abord « Analyser le prospect » pour des arguments plus solides"}
        </span>
      </div>
      <ErrorBox error={error} />
      {result && (
        <div className="ai-result small">
          <div className="side-label">Objets proposés (choisissez celui à tester)</div>
          {result.r.objets.map((o, i) => (
            <label key={i} className="radio">
              <input type="radio" checked={pick === i} onChange={() => { setPick(i); draft(result.r, result.model, i); }} />
              {o.objet} <span className="muted">· {o.approche}</span>
            </label>
          ))}
          <p><span className="muted">Stratégie :</span> {result.r.strategie}</p>
          <p><span className="muted">Ensuite :</span> {result.r.prochaine_etape}
            {result.r.relance_dans_jours > 0 ? ` · relance conseillée dans ${result.r.relance_dans_jours} j` : " · pas de relance"}
            <span className="muted"> · {usd(result.cost)}</span></p>
        </div>
      )}
    </div>
  );
}
