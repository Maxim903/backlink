"use client";

import { useMemo, useState } from "react";
import { useStore } from "./store";
import { DataTable, ErrorBox, Stat, type Column } from "./ui";
import { fmt } from "@/lib/client";
import { marketLabel } from "@/lib/markets";

/** Étapes atteintes par un run, d'après les endpoints appelés (archivés dans BigQuery). */
const STEP_ENDPOINTS: [number, string][] = [
  [0, "categories_for_domain"],
  [1, "keywords_for_categories"],
  [2, "serp_competitors"],
  [3, "bulk_ranks"],
  [3, "bulk_traffic_estimation"],
  [4, "backlinks/summary"],
  [4, "backlinks/backlinks"],
  [4, "referring_domains"],
  [5, "domain_intersection"],
];

type Where = "local" | "cloud" | "bigquery";

interface Row {
  id: string;
  niche: string;
  market: string;
  createdAt: string | null;
  lastActivity: string;
  keywords: number | null;
  domains: number | null;
  backlinks: number | null;
  opportunities: number | null;
  calls: number | null;
  cost: number | null;
  steps: number[];
  local: boolean;
  localUpdatedAt?: string;
  cloudUpdatedAt?: string;
  inBigQuery: boolean;
  /** Où trouver la version la plus complète. */
  best: Where;
}

export default function History({ onOpened }: { onOpened: () => void }) {
  const { state, projects, remote, cloud, refreshRemote, openProject, restoreProject, backupAll, busy, setBusy } = useStore();
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const rows = useMemo<Row[]>(() => {
    const map = new Map<string, Row>();
    const get = (id: string) => {
      let r = map.get(id);
      if (!r) {
        r = {
          id, niche: "", market: "", createdAt: null, lastActivity: "", keywords: null, domains: null,
          backlinks: null, opportunities: null, calls: null, cost: null, steps: [], local: false,
          inBigQuery: false, best: "bigquery",
        };
        map.set(id, r);
      }
      return r;
    };
    for (const run of remote?.runs ?? []) {
      const r = get(run.id);
      r.inBigQuery = true;
      r.niche ||= run.niche ?? "";
      if (run.locationCode && run.languageCode) r.market = marketLabel(run.locationCode, run.languageCode);
      r.createdAt = run.firstAt;
      r.lastActivity = run.lastAt;
      r.calls = run.calls;
      r.cost = run.cost;
      r.steps = [...new Set(STEP_ENDPOINTS.filter(([, e]) => run.endpoints.some((x) => x.includes(e))).map(([n]) => n))];
    }
    for (const p of remote?.saved ?? []) {
      const r = get(p.id);
      r.niche = p.niche || r.niche;
      if (p.locationCode && p.languageCode) r.market = marketLabel(p.locationCode, p.languageCode);
      r.createdAt ??= p.createdAt;
      r.cloudUpdatedAt = p.updatedAt;
      r.keywords = p.keywords; r.domains = p.domains; r.backlinks = p.backlinks; r.opportunities = p.opportunities;
      if (p.updatedAt > r.lastActivity) r.lastActivity = p.updatedAt;
      r.best = "cloud";
    }
    for (const p of projects) {
      const r = get(p.id);
      r.local = true;
      r.localUpdatedAt = p.updatedAt;
      r.niche = p.niche || r.niche;
      r.market = p.market;
      r.keywords = p.keywords; r.domains = p.domains;
      if (p.updatedAt > r.lastActivity) r.lastActivity = p.updatedAt;
      r.best = "local";
    }
    // Le projet ouvert : chiffres en direct.
    const cur = map.get(state.runId);
    if (cur) {
      cur.backlinks = Object.keys(state.backlinks).length;
      cur.opportunities = state.pairs.length || state.opportunities.length;
    }
    return [...map.values()].sort((a, b) => b.lastActivity.localeCompare(a.lastActivity));
  }, [remote, projects, cloud.savedAt, state.runId, state.backlinks, state.opportunities, state.pairs]);

  const counts = useMemo(() => ({
    total: rows.length,
    local: rows.filter((r) => r.local).length,
    cloud: rows.filter((r) => r.cloudUpdatedAt || cloud.savedAt[r.id]).length,
    bqOnly: rows.filter((r) => !r.local && !r.cloudUpdatedAt && !cloud.savedAt[r.id]).length,
    cost: rows.reduce((s, r) => s + (r.cost ?? 0), 0),
    calls: rows.reduce((s, r) => s + (r.calls ?? 0), 0),
  }), [rows, cloud.savedAt]);

  const refresh = async () => {
    setRefreshing(true);
    try { await refreshRemote(); } finally { setRefreshing(false); }
  };

  const act = async (label: string, fn: () => Promise<void>, thenOpen = true) => {
    setError(null);
    setBusy(label);
    try {
      await fn();
      if (thenOpen) onOpened();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const cloudNewer = (r: Row) => Boolean(r.local && r.cloudUpdatedAt && r.localUpdatedAt && r.cloudUpdatedAt > r.localUpdatedAt);

  const columns: Column<Row>[] = [
    {
      key: "niche", label: "Projet", value: (r) => `${r.niche} ${r.id}`,
      render: (r) => (
        <div>
          <b>{r.niche || "Sans nom"}</b> {r.id === state.runId && <span className="badge p-cible">ouvert</span>}
          <div className="small muted"><code>{r.id}</code></div>
        </div>
      ),
    },
    { key: "market", label: "Marché" },
    {
      key: "lastActivity", label: "Dernière activité", value: (r) => r.lastActivity,
      render: (r) => (
        <div className="nowrap">
          {r.lastActivity ? new Date(r.lastActivity).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "–"}
          {r.createdAt && <div className="small muted">créé le {fmt.date(r.createdAt)}</div>}
        </div>
      ),
    },
    {
      key: "steps", label: "Étapes lancées", value: (r) => r.steps.length,
      render: (r) => (
        <span className="steps-done" title="Étapes pour lesquelles des appels sont archivés dans BigQuery">
          {[0, 1, 2, 3, 4, 5].map((n) => <span key={n} className={r.steps.includes(n) ? "on" : ""}>{n}</span>)}
        </span>
      ),
    },
    { key: "keywords", label: "Mots-clés", numeric: true, render: (r) => fmt.int(r.keywords ?? undefined) },
    { key: "domains", label: "Domaines", numeric: true, render: (r) => fmt.int(r.domains ?? undefined) },
    { key: "backlinks", label: "Sites analysés", numeric: true, render: (r) => fmt.int(r.backlinks ?? undefined) },
    { key: "opportunities", label: "Couples", numeric: true, render: (r) => fmt.int(r.opportunities ?? undefined) },
    { key: "calls", label: "Appels", numeric: true, render: (r) => fmt.int(r.calls ?? undefined) },
    { key: "cost", label: "Coût", numeric: true, render: (r) => fmt.usd(r.cost ?? undefined) },
    {
      key: "where", label: "Sauvegarde",
      value: (r) => [r.local && "navigateur", (r.cloudUpdatedAt || cloud.savedAt[r.id]) && "cloud", r.inBigQuery && "bigquery"].filter(Boolean).join(" "),
      render: (r) => {
        const inCloud = Boolean(r.cloudUpdatedAt || cloud.savedAt[r.id]);
        return (
          <div className="badges">
            {r.local && <span className="badge">navigateur</span>}
            {inCloud
              ? <span className="badge p-cible" title={`Sauvegardé dans gs://…/projects/${r.id}.json.gz`}>cloud ✓</span>
              : r.local && <span className="badge p-generaliste" title={cloud.errors[r.id] ?? "Sera envoyé à la prochaine synchronisation"}>{cloud.errors[r.id] ? "cloud ✕" : "cloud en attente"}</span>}
            {r.inBigQuery && <span className="badge" title="Appels archivés dans BigQuery (api_calls)">BigQuery</span>}
            {cloudNewer(r) && <span className="badge p-geant" title="Une version plus récente de ce projet est dans le cloud (autre navigateur ?)">cloud plus récent</span>}
          </div>
        );
      },
    },
    {
      key: "actions", label: "", value: () => "",
      render: (r) => (
        <div className="row tight nowrap">
          {r.local && r.id !== state.runId && (
            <button className="btn ghost sm" disabled={!!busy} onClick={() => act("Ouverture du projet…", () => openProject(r.id))}>Ouvrir</button>
          )}
          {(r.cloudUpdatedAt || cloud.savedAt[r.id]) && (!r.local || cloudNewer(r)) && (
            <button
              className="btn sm"
              disabled={!!busy}
              onClick={() =>
                (!r.local || confirm("Remplacer la version de ce navigateur par celle du cloud ?")) &&
                act("Récupération du projet depuis le cloud…", () => restoreProject(r.id, "cloud"))
              }
            >
              Restaurer
            </button>
          )}
          {r.inBigQuery && !r.local && !r.cloudUpdatedAt && !cloud.savedAt[r.id] && (
            <button
              className="btn sm"
              disabled={!!busy}
              title="Recrée le projet à partir des résultats archivés dans BigQuery (dernier lancement de chaque étape)"
              onClick={() => act("Reconstitution du projet depuis BigQuery…", () => restoreProject(r.id, "bigquery"))}
            >
              Reconstituer
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="card">
      <div className="actions">
        <h2 className="grow">Historique des projets</h2>
        <button className="btn ghost sm" disabled={refreshing || !!busy} onClick={refresh}>{refreshing ? "Actualisation…" : "Actualiser"}</button>
        <button
          className="btn sm"
          disabled={!!busy || cloud.enabled !== true || cloud.syncing}
          onClick={() => act("Sauvegarde des projets dans le cloud…", backupAll, false)}
        >
          {cloud.syncing ? "Sauvegarde…" : "Sauvegarder maintenant"}
        </button>
      </div>
      <p className="muted small">
        Tous les projets lancés : ceux de ce navigateur, ceux sauvegardés dans le bucket (<code>projects/</code>) et tous les
        <code> run_id</code> archivés dans BigQuery. Chaque projet est sauvegardé automatiquement dans le cloud quelques secondes
        après chaque modification ; il peut être restauré depuis n&apos;importe quel navigateur. Un ancien run qui n&apos;a
        jamais été sauvegardé peut être <b>reconstitué</b> à partir des tables BigQuery.
      </p>

      {cloud.enabled === false && <ErrorBox error="Sauvegarde cloud désactivée : GCP_SERVICE_ACCOUNT_KEY absente. Seuls les projets de ce navigateur sont listés." />}
      <ErrorBox error={cloud.error ?? null} />
      {remote?.errors?.saved && <ErrorBox error={`Lecture des sauvegardes impossible : ${remote.errors.saved} (le compte de service doit pouvoir lire et lister le bucket : rôle Storage Object User).`} />}
      {remote?.errors?.runs && <ErrorBox error={`Lecture de BigQuery impossible : ${remote.errors.runs}`} />}
      <ErrorBox error={error} />

      <div className="stats">
        <Stat label="Projets connus" value={fmt.int(counts.total)} />
        <Stat label="Dans ce navigateur" value={fmt.int(counts.local)} />
        <Stat label="Sauvegardés dans le cloud" value={fmt.int(counts.cloud)} />
        <Stat label="Seulement dans BigQuery" value={fmt.int(counts.bqOnly)} />
        <Stat label="Appels archivés" value={fmt.int(counts.calls)} />
        <Stat label="Dépense totale" value={fmt.usd(counts.cost)} />
      </div>

      {!remote && cloud.enabled !== false ? (
        <p className="muted">Chargement de l&apos;historique…</p>
      ) : (
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(r) => r.id}
          exportName="historique-projets.csv"
          rowClass={(r) => (r.id === state.runId ? "current-row" : undefined)}
          empty="Aucun projet pour l'instant."
        />
      )}
    </div>
  );
}
