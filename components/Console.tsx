"use client";

import { useEffect, useState } from "react";
import { StoreProvider, useStore } from "./store";
import ProjectPanel from "./ProjectPanel";
import { marketLabel } from "@/lib/markets";
import { useFilteredKeywords } from "./Step1Keywords";
import { useCandidates } from "./Step3Cleanup";
import Step0Categories from "./Step0Categories";
import Step1Keywords from "./Step1Keywords";
import Step2Competitors from "./Step2Competitors";
import Step3Cleanup from "./Step3Cleanup";
import Step4Backlinks from "./Step4Backlinks";
import Step5Opportunities from "./Step5Opportunities";
import Step6Contacts from "./Step6Contacts";
import History from "./History";
import Crm from "./crm/Crm";
import { CrmProvider, useCrm } from "./crm/CrmProvider";
import { crmStats } from "@/lib/crm";
import { fmt } from "@/lib/client";

const STEPS = [
  { title: "Catégories", Comp: Step0Categories },
  { title: "Mots-clés", Comp: Step1Keywords },
  { title: "Domaines", Comp: Step2Competitors },
  { title: "Nettoyage", Comp: Step3Cleanup },
  { title: "Backlinks", Comp: Step4Backlinks },
  { title: "Couples", Comp: Step5Opportunities },
  { title: "Contacts", Comp: Step6Contacts },
];

export default function Console() {
  return (
    <StoreProvider>
      <CrmProvider>
        <Shell />
      </CrmProvider>
    </StoreProvider>
  );
}

interface Status {
  configured: boolean; login?: string; balance?: number | null; error?: string;
  archive?: { enabled: boolean; projectId: string; bucket: string; dataset: string; location: string };
}

const ARCHIVE_LABEL: Record<string, string> = { ok: "✓ archivé", partial: "⚠ partiel", error: "✕ échec", disabled: "—" };

function Shell() {
  const { state, update, busy, ready, cloud, remote, projects } = useStore();
  const [step, setStep] = useState(0);
  const [view, setView] = useState<"steps" | "history" | "crm">("steps");
  const [stepsOpen, setStepsOpen] = useState(true);
  useEffect(() => { if (localStorage.getItem("nav:steps-open") === "0") setStepsOpen(false); }, []);
  const toggleSteps = (open: boolean) => { setStepsOpen(open); localStorage.setItem("nav:steps-open", open ? "1" : "0"); };
  const { crm, ready: crmReady } = useCrm();
  const crmTodo = crmReady ? (() => { const s = crmStats(crm); return s.overdue + s.dueToday; })() : 0;
  const [status, setStatus] = useState<Status | null>(null);
  const [showLog, setShowLog] = useState(false);
  const keptKeywords = useFilteredKeywords();
  const candidates = useCandidates();
  const lastArchive = state.log.find((l) => l.archive)?.archive;

  const refreshStatus = () =>
    fetch("/api/status").then((r) => r.json()).then(setStatus).catch((e) => setStatus({ configured: false, error: String(e) }));

  useEffect(() => { refreshStatus(); }, []);
  // Rafraîchit le solde après chaque série d'appels.
  useEffect(() => { if (!busy && state.log.length) refreshStatus(); }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = [
    state.categories.length,
    keptKeywords.length,
    state.competitors.length,
    state.selectedDomains.length || candidates.length,
    Object.values(state.backlinks).filter((b) => b.summary || b.backlinks || b.referring).length,
    state.pairs.length || state.opportunities.length,
    Object.values(state.enrich ?? {}).filter((e) => e.contacts?.bestEmail).length,
  ];

  const { Comp } = STEPS[step];

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">↗</div>
          <div>
            <div className="brand-name">Console backlinks</div>
            <div className="muted small">{state.niche || "niche sans nom"} · {marketLabel(state.locationCode, state.languageCode)}</div>
          </div>
        </div>

        <nav className="steps">
          <button
            className={`step-link group-link ${view !== "crm" ? "active" : ""}`}
            aria-expanded={stepsOpen}
            onClick={() => {
              // Depuis une autre vue : ouvre la collecte ; déjà dessus : replie / déplie les étapes.
              if (view === "crm") { setView("steps"); toggleSteps(true); } else toggleSteps(!stepsOpen);
            }}
          >
            <span className="step-num">⌕</span>
            <span className="step-title">Collecte</span>
            <span className="step-count">
              {!stepsOpen && view === "steps" ? `${step} · ${STEPS[step].title}` : !stepsOpen && view === "history" ? "Historique" : ""} <span className={`chevron ${stepsOpen ? "open" : ""}`}>›</span>
            </span>
          </button>
          {stepsOpen && (
            <div className="sub-steps">
              {STEPS.map((s, i) => (
                <button key={s.title} className={`step-link sub ${view === "steps" && i === step ? "on" : ""}`} onClick={() => { setStep(i); setView("steps"); }}>
                  <span className="step-num">{i}</span>
                  <span className="step-title">{s.title}</span>
                  <span className="step-count">{counts[i] ? fmt.int(counts[i]) : ""}</span>
                </button>
              ))}
              <button className={`step-link sub ${view === "history" ? "on" : ""}`} onClick={() => setView("history")}>
                <span className="step-num">⟲</span>
                <span className="step-title">Historique</span>
                <span className="step-count">{remote ? fmt.int(new Set([...projects.map((p) => p.id), ...remote.saved.map((p) => p.id), ...remote.runs.map((r) => r.id)]).size) : ""}</span>
              </button>
            </div>
          )}
          <button className={`step-link crm-link ${view === "crm" ? "on" : ""}`} onClick={() => { setView("crm"); window.scrollTo(0, 0); }}>
            <span className="step-num">✉</span>
            <span className="step-title">CRM</span>
            <span className={`step-count${crmTodo ? " todo-count" : ""}`} title={crmTodo ? "Relances à faire" : "Prospects"}>
              {crmTodo ? fmt.int(crmTodo) : crmReady && crm.prospects.length ? fmt.int(crm.prospects.length) : ""}
            </span>
          </button>
        </nav>

        <ProjectPanel />

        <div className="side-block">
          <div className="side-label">Sauvegarde cloud</div>
          {cloud.enabled === null ? (
            <div className="muted small">Vérification…</div>
          ) : !cloud.enabled ? (
            <div className="small muted">Désactivée (GCP_SERVICE_ACCOUNT_KEY absente) : projets uniquement dans ce navigateur.</div>
          ) : cloud.errors[state.runId] ? (
            <div className="error-text small" title={cloud.errors[state.runId]}>✕ Échec de la sauvegarde : {cloud.errors[state.runId]}</div>
          ) : cloud.syncing ? (
            <div className="small">Synchronisation des projets…</div>
          ) : (
            <div className="small">
              {cloud.savedAt[state.runId] || remote?.saved.some((p) => p.id === state.runId) ? (
                <span className="ok-text">✓ Projet sauvegardé</span>
              ) : (
                <span className="muted">Sauvegarde automatique après chaque modification</span>
              )}
              {cloud.savedAt[state.runId] && <span className="muted"> · {new Date(cloud.savedAt[state.runId]).toLocaleTimeString("fr-FR")}</span>}
              <div className="muted"><code>gs://…/projects/</code></div>
            </div>
          )}
          {cloud.error && <div className="error-text small">{cloud.error}</div>}
          <button className="link small" onClick={() => setView("history")}>Voir tout l&apos;historique</button>
        </div>

        <div className="side-block">
          <div className="side-label">Compte DataForSEO</div>
          {!status ? (
            <div className="muted small">Vérification…</div>
          ) : status.error ? (
            <div className="error-text small">{status.error}</div>
          ) : (
            <div className="small">
              <div>Solde : <b>{fmt.usd(status.balance)}</b></div>
              <div className="muted">{status.login}</div>
            </div>
          )}
          <div className="small">Dépensé (cette console) : <b>{fmt.usd(state.spent)}</b></div>
          <button className="link small" onClick={() => setShowLog(!showLog)}>
            {showLog ? "Masquer" : "Voir"} le journal ({state.log.length})
          </button>
        </div>

        <div className="side-block">
          <div className="side-label">Archivage Google Cloud</div>
          {!status?.archive ? (
            <div className="muted small">…</div>
          ) : status.archive.enabled ? (
            <div className="small">
              <div>JSON brut : <code>gs://{status.archive.bucket}/raw/</code></div>
              <div>Tables : <code>{status.archive.dataset}.*</code></div>
              <div className="muted">{status.archive.projectId} · {status.archive.location}</div>
              {lastArchive && lastArchive.status !== "ok" && lastArchive.status !== "disabled" && (
                <div className="error-text">Dernier archivage : {lastArchive.error}</div>
              )}
            </div>
          ) : (
            <div className="small muted">Désactivé (GCP_SERVICE_ACCOUNT_KEY absente).</div>
          )}
        </div>

      </aside>

      <main className="main">
        {busy && <div className="busy-banner"><span className="spinner" /> {busy}</div>}

        {showLog && (
          <div className="card log">
            <div className="actions">
              <h2 className="grow">Journal des appels</h2>
              <button className="btn ghost sm" onClick={() => update({ log: [], spent: 0 })}>Vider</button>
            </div>
            <table>
              <thead><tr><th>Heure</th><th>Endpoint</th><th>Détail</th><th className="num">Coût</th><th>Archive</th></tr></thead>
              <tbody>
                {state.log.map((l, i) => (
                  <tr key={i} className={l.error ? "error-row" : undefined}>
                    <td>{new Date(l.at).toLocaleString("fr-FR")}</td>
                    <td><code>{l.endpoint.replace("/v3/", "")}</code></td>
                    <td>{l.info}</td>
                    <td className="num">{fmt.usd(l.cost)}</td>
                    <td
                      className={l.archive?.status === "ok" ? "ok-text" : l.archive?.error ? "error-cell" : "muted"}
                      title={
                        l.archive?.error ??
                        [l.archive?.rawUri, ...(l.archive?.tables ?? []).map((t) => `${t.table} : ${t.rows} lignes (${t.state})`)]
                          .filter(Boolean).join("\n")
                      }
                    >
                      {l.archive ? ARCHIVE_LABEL[l.archive.status] : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {state.restoredFrom === "bigquery" && view === "steps" && (
          <div className="card notice small">
            Projet reconstitué à partir des tables BigQuery : dernier lancement de chaque étape. Les réglages qui ne sont pas
            archivés (exclusions, seuils, mots-clés retirés à la main) ont repris leurs valeurs par défaut.{" "}
            <button className="link" onClick={() => update({ restoredFrom: undefined })}>OK</button>
          </div>
        )}

        {!ready ? (
          <p className="muted">Chargement des projets…</p>
        ) : view === "crm" ? (
          <Crm />
        ) : view === "history" ? (
          <History onOpened={() => { setView("steps"); setStep(0); }} />
        ) : (
          <Comp key={state.runId} />
        )}

        {view === "steps" && <div className="step-nav">
          <button className="btn ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>← {STEPS[step - 1]?.title ?? ""}</button>
          <button className="btn" disabled={step === STEPS.length - 1} onClick={() => { setStep(step + 1); window.scrollTo(0, 0); }}>
            {STEPS[step + 1]?.title ?? ""} →
          </button>
        </div>}
      </main>
    </div>
  );
}
