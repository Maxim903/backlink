"use client";

import { useMemo, useState } from "react";
import { useStore } from "./store";
import { DataTable, ErrorBox, Field, Progress, StepHeader } from "./ui";
import { fmt, normalizeDomain, parseList } from "@/lib/client";
import { byTarget, bySource, linkingDomains, pairKey, pairsFromIntersection, pairsFromLocal, peersOf, sortPairs, type Pair, type PairMethod } from "@/lib/pairs";
import { useTrafficEstimator } from "./useTraffic";
import { FORMAT_LABEL, FORMAT_OFFER, sourceFormats, type LinkFormat } from "@/lib/linkFormat";
import { useCrm } from "./crm/CrmProvider";
import { STAGE_LABEL, upsertProspects, type Prospect } from "@/lib/crm";

/** Limite de l'API domain_intersection : 20 domaines par appel. */
const MAX_PEERS = 20;
const NONE = "__aucune__";

const BAND_LABEL: Record<string, string> = { ok: "Dans la fourchette", geant: "Trop gros", petit: "Trop petit", inconnu: "–" };

export default function Step5Opportunities() {
  const { state, update, call, busy, setBusy } = useStore();
  const [limit, setLimit] = useState(1000);
  const [onlyNew, setOnlyNew] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Filtres d'affichage
  const [targetFilter, setTargetFilter] = useState("");
  const [minPeers, setMinPeers] = useState(2);
  const [maxSpam, setMaxSpam] = useState(100);
  const [inBandOnly, setInBandOnly] = useState(false);
  const [view, setView] = useState<"pairs" | "sources" | "targets">("pairs");
  const { crm, mutate: mutateCrm } = useCrm();
  const [pickSources, setPickSources] = useState<Set<string>>(new Set());
  const [pickTargets, setPickTargets] = useState<Set<string>>(new Set());
  const [crmMsg, setCrmMsg] = useState<string | null>(null);
  const inCrm = useMemo(() => new Map(crm.prospects.map((p) => [`${p.kind}|${p.domain}`, p])), [crm.prospects]);
  const estimate = useTrafficEstimator();

  const pool = state.selectedDomains;
  const extra = useMemo(
    () => [...new Set(parseList(state.pairExtra).map(normalizeDomain).filter(Boolean))],
    [state.pairExtra],
  );
  const chosen = useMemo(
    () => new Set(state.pairTargets.length ? state.pairTargets : pool),
    [state.pairTargets, pool],
  );
  const targets = useMemo(() => [...new Set([...pool.filter((d) => chosen.has(d)), ...extra])], [pool, chosen, extra]);
  const todo = onlyNew ? targets.filter((t) => !state.pairRuns[t]) : targets;
  const maxPeers = Math.min(state.pairMethod === "A" ? MAX_PEERS : 1000, Math.max(1, state.pairMaxPeers));

  // Méthode B : couverture des données de l'étape 4
  const withData = useMemo(
    () => new Set(Object.keys(state.backlinks).filter((d) => linkingDomains(state.backlinks[d]) !== null)),
    [state.backlinks],
  );
  const poolWithData = pool.filter((d) => withData.has(d)).length;
  const targetsVerified = todo.filter((t) => withData.has(t)).length;

  const toggleTarget = (d: string) => {
    const cur = [...chosen].filter((x) => x !== NONE);
    const next = chosen.has(d) ? cur.filter((x) => x !== d) : [...cur, d];
    // Liste vide = toutes les cibles : « aucune » est notée par un marqueur.
    update({ pairTargets: next.length ? next : [NONE] });
  };

  /** Remplace les couples d'une cible par ceux du nouveau calcul. */
  const store = (target: string, pairs: Pair[], peers: string[], method: PairMethod, unverified?: boolean) =>
    update((s) => ({
      pairs: [...s.pairs.filter((p) => p.target !== target), ...pairs],
      pairRuns: { ...s.pairRuns, [target]: { at: new Date().toISOString(), method, peers, count: pairs.length, unverified } },
    }));

  const run = async () => {
    if (!todo.length) return;
    setError(null);
    const errors: string[] = [];
    if (state.pairMethod === "B") {
      for (const t of todo) {
        const peers = peersOf(t, pool, maxPeers);
        const r = pairsFromLocal(t, peers, state.backlinks);
        if (!r.peersWithData.length) { errors.push(`${t} : aucun pair n'a de domaines référents récupérés (étape 4).`); continue; }
        store(t, r.pairs, r.peersWithData, "B", r.unverified);
      }
      setError(errors.length ? errors.join("\n") : null);
      return;
    }
    setBusy("Recherche des couples (domain_intersection)…");
    setProgress({ done: 0, total: todo.length });
    for (let i = 0; i < todo.length; i++) {
      const t = todo[i];
      const peers = peersOf(t, pool, maxPeers);
      if (peers.length < 2) { errors.push(`${t} : il faut au moins 2 pairs (sélectionnez d'autres domaines à l'étape 3).`); continue; }
      try {
        const task: Record<string, unknown> = {
          targets: Object.fromEntries(peers.map((p, j) => [String(j + 1), p])),
          exclude_targets: [t],
          intersection_mode: "partial",
          limit,
        };
        const res = await call<any>("/v3/backlinks/domain_intersection/live", task, `Couples pour ${t} (${peers.length} pairs)`);
        store(t, pairsFromIntersection(t, peers, res[0]?.items ?? []), peers, "A");
      } catch (e) {
        errors.push(`${t} : ${(e as Error).message}`);
      }
      setProgress({ done: i + 1, total: todo.length });
    }
    setError(errors.length ? errors.join("\n") : null);
    setBusy(null);
  };

  const sources = useMemo(() => [...new Set(state.pairs.map((p) => p.source))], [state.pairs]);
  const missingTraffic = sources.filter((d) => !state.pairs.some((p) => p.source === d && p.totalEtv != null));

  const fetchTraffic = async () => {
    setError(null);
    setBusy("Estimation du trafic des domaines sources…");
    try {
      const traffic = await estimate(missingTraffic, (done, total) => setProgress({ done, total, label: "Trafic" }));
      update((s) => ({
        pairs: s.pairs.map((p) => {
          const t = traffic.get(p.source);
          return t ? { ...p, totalEtv: t.etv, totalKeywords: t.count } : p;
        }),
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const band = (p: Pair) =>
    p.totalEtv == null ? "inconnu" : p.totalEtv > state.trafficMax ? "geant" : p.totalEtv < state.trafficMin ? "petit" : "ok";
  const hasTraffic = state.pairs.some((p) => p.totalEtv != null);

  const shown = useMemo(
    () =>
      sortPairs(state.pairs).filter(
        (p) =>
          (!targetFilter || p.target === targetFilter) &&
          p.peersCount >= minPeers &&
          (p.spamScore ?? 0) <= maxSpam &&
          (!inBandOnly || band(p) === "ok"),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.pairs, targetFilter, minPeers, maxSpam, inBandOnly, state.trafficMin, state.trafficMax],
  );

  const sourceRows = useMemo(() => bySource(shown), [shown]);
  const formats = useMemo(() => sourceFormats(state.backlinks), [state.backlinks]);
  const formatCoverage = sourceRows.filter((r) => formats.has(r.source)).length;
  const targetRows = useMemo(
    () =>
      byTarget(shown, state.pairs, state.pairRuns, (d) => {
        const v = state.backlinks[d]?.summary?.referring_domains;
        return typeof v === "number" ? v : null;
      }),
    [shown, state.pairs, state.pairRuns, state.backlinks],
  );
  const bandOf = (etv: number | null | undefined) =>
    etv == null ? "inconnu" : etv > state.trafficMax ? "geant" : etv < state.trafficMin ? "petit" : "ok";

  const toggler = (set: (f: (s: Set<string>) => Set<string>) => void) => ({
    onToggle: (k: string, on: boolean) => set((s) => { const n = new Set(s); if (on) n.add(k); else n.delete(k); return n; }),
    onToggleAll: (keys: string[], on: boolean) => set((s) => { const n = new Set(s); keys.forEach((k) => (on ? n.add(k) : n.delete(k))); return n; }),
  });

  /** Ajoute au CRM les sources ou cibles choisies (mise à jour si déjà présentes). */
  const addToCrm = (kind: "source" | "cible", domains: string[]) => {
    const incoming: Omit<Prospect, "id" | "stage" | "createdAt" | "updatedAt">[] =
      kind === "source"
        ? sourceRows.filter((r) => domains.includes(r.source)).map((r) => {
            const f = formats.get(r.source);
            return {
              domain: r.source, kind, related: r.targets, rank: r.rank, spamScore: r.spamScore, traffic: r.totalEtv ?? null,
              format: f ? FORMAT_LABEL[f.format] : undefined, niche: state.niche || undefined, runId: state.runId,
            };
          })
        : targetRows.filter((r) => domains.includes(r.target)).map((r) => ({
            domain: r.target, kind,
            related: sortPairs(state.pairs.filter((p) => p.target === r.target)).slice(0, 10).map((p) => p.source),
            niche: state.niche || undefined, runId: state.runId,
          }));
    const { added, updated } = upsertProspects(crm, incoming);
    mutateCrm((d) => upsertProspects(d, incoming).data);
    setCrmMsg(`CRM : ${added} ajouté(s), ${updated} mis à jour. Retrouvez-les dans CRM → Prospects.`);
    (kind === "source" ? setPickSources : setPickTargets)(new Set());
  };

  const crmColumn = (kind: "source" | "cible", domainOf: (r: any) => string) => ({
    key: "crm", label: "CRM",
    value: (r: any) => { const p = inCrm.get(`${kind}|${domainOf(r)}`); return p ? STAGE_LABEL[p.stage] : ""; },
    render: (r: any) => { const p = inCrm.get(`${kind}|${domainOf(r)}`); return p ? <span className={`badge st-${p.stage}`}>{STAGE_LABEL[p.stage]}</span> : <span className="muted">–</span>; },
  });

  const runTargets = Object.keys(state.pairRuns).sort();
  const shownPerTarget = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of shown) m.set(p.target, (m.get(p.target) ?? 0) + 1);
    return m;
  }, [shown]);

  return (
    <section>
      <StepHeader n={5} title="Couples cible ← source" endpoint="POST /v3/backlinks/domain_intersection/live">
        Pour chaque domaine cible : les sites qui font des liens vers d&apos;autres sites de la niche (ses pairs) mais
        pas encore vers lui. Chaque ligne est un couple à proposer en intermédiation.
      </StepHeader>

      <div className="card">
        <h2>Domaines cibles ({targets.length})</h2>
        {pool.length === 0 ? (
          <p className="muted">Sélectionnez des domaines à l&apos;étape 3 : ils servent de cibles et de pairs.</p>
        ) : (
          <>
            <div className="actions">
              <span className="muted small grow">Domaines sélectionnés à l&apos;étape 3 (cliquer pour inclure / exclure comme cible) :</span>
              <button className="link small" onClick={() => update({ pairTargets: [] })}>Toutes</button>
              <button className="link small" onClick={() => update({ pairTargets: [NONE] })}>Aucune</button>
            </div>
            <div className="chips">
              {pool.map((d) => (
                <button key={d} className={`chip toggle ${chosen.has(d) ? "on" : ""}`} onClick={() => toggleTarget(d)}
                  title={state.pairRuns[d] ? `${state.pairRuns[d].count} couples (méthode ${state.pairRuns[d].method}, ${fmt.date(state.pairRuns[d].at)})` : "Pas encore calculé"}>
                  {d}{state.pairRuns[d] ? ` · ${state.pairRuns[d].count}` : ""}
                </button>
              ))}
            </div>
          </>
        )}
        <Field label="Autres domaines cibles (clients hors sélection)" hint="Un par ligne. Leurs pairs sont les domaines sélectionnés à l'étape 3.">
          <textarea rows={3} value={state.pairExtra} onChange={(e) => update({ pairExtra: e.target.value })} placeholder={"client1.fr\nclient2.fr"} />
        </Field>

        <div className="form-grid mt">
          <Field label="Méthode">
            <select value={state.pairMethod} onChange={(e) => update({ pairMethod: e.target.value as PairMethod })}>
              <option value="A">A · DataForSEO (domain_intersection)</option>
              <option value="B">B · Calcul local (données de l&apos;étape 4)</option>
            </select>
          </Field>
          <Field label="Pairs par cible (max)" hint={state.pairMethod === "A" ? "20 au plus (limite de l'API), pris dans l'ordre de l'étape 3." : "Pris dans l'ordre de l'étape 3."}>
            <input type="number" min={1} max={state.pairMethod === "A" ? MAX_PEERS : 1000} value={state.pairMaxPeers}
              onChange={(e) => update({ pairMaxPeers: Math.max(1, +e.target.value || 1) })} />
          </Field>
          {state.pairMethod === "A" && (
            <Field label="Sources par cible (limit)" hint="1 000 au plus.">
              <input type="number" min={1} max={1000} value={limit} onChange={(e) => setLimit(Math.min(1000, Math.max(1, +e.target.value || 1)))} />
            </Field>
          )}
        </div>

        {state.pairMethod === "A" ? (
          <p className="muted small">
            1 appel par cible. Les sources qui font déjà un lien vers la cible sont exclues par l&apos;API (<code>exclude_targets</code>).
            L&apos;appel renvoie au plus {fmt.int(limit)} sources par cible, dans l&apos;ordre de l&apos;API : avec beaucoup de pairs, toutes
            les sources ne sont pas forcément renvoyées.
          </p>
        ) : (
          <p className="muted small">
            Aucun appel : utilise les domaines référents et backlinks déjà récupérés à l&apos;étape 4.
            Pairs avec données : <b>{poolWithData}/{pool.length}</b>. Cibles dont les liens existants sont vérifiables :{" "}
            <b>{targetsVerified}/{todo.length}</b>
            {targetsVerified < todo.length && " (pour les autres, une source peut déjà faire un lien vers la cible : marquées ⚠)"}.
            La couverture dépend du nombre de domaines référents récupérés par domaine.
          </p>
        )}

        <div className="actions">
          <button className="btn primary" disabled={!!busy || !todo.length} onClick={run}>
            Calculer les couples ({todo.length} cible{todo.length > 1 ? "s" : ""})
          </button>
          <label className="checkbox">
            <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} />
            Seulement les cibles pas encore calculées
          </label>
          <span className="muted">{state.pairMethod === "A" ? `${todo.length} appel(s)` : "0 appel"}</span>
        </div>
        {progress && busy && <Progress {...progress} />}
      </div>

      <ErrorBox error={error} />

      <div className="card">
        <div className="actions">
          <h2>Résultats</h2>
          <div className="tabs">
            <button className={view === "pairs" ? "on" : ""} onClick={() => setView("pairs")}>Couples ({fmt.int(shown.length)})</button>
            <button className={view === "sources" ? "on" : ""} onClick={() => setView("sources")}>Sources ({fmt.int(sourceRows.length)})</button>
            <button className={view === "targets" ? "on" : ""} onClick={() => setView("targets")}>Cibles ({fmt.int(targetRows.length)})</button>
          </div>
          <span className="grow muted small">{fmt.int(state.pairs.length)} couples au total</span>
          <button className="btn" disabled={!!busy || !missingTraffic.length} onClick={fetchTraffic}>
            Estimer le trafic des sources
          </button>
          <span className="muted">{Math.ceil(missingTraffic.length / 1000)} appel(s)</span>
          <button className="btn ghost sm danger" disabled={!!busy || !state.pairs.length}
            onClick={() => confirm("Effacer tous les couples calculés ?") && update({ pairs: [], pairRuns: {} })}>
            Effacer
          </button>
        </div>

        <div className="form-grid">
          <Field label="Cible">
            <select value={targetFilter} onChange={(e) => setTargetFilter(e.target.value)}>
              <option value="">Toutes ({runTargets.length})</option>
              {runTargets.map((t) => (
                <option key={t} value={t}>{t} ({shownPerTarget.get(t) ?? 0})</option>
              ))}
            </select>
          </Field>
          <Field label="Pairs liés minimum" hint="La source fait des liens vers au moins N pairs.">
            <input type="number" min={1} value={minPeers} onChange={(e) => setMinPeers(Math.max(1, +e.target.value || 1))} />
          </Field>
          <Field label="Spam score maximum">
            <input type="number" min={0} max={100} value={maxSpam} onChange={(e) => setMaxSpam(Math.min(100, Math.max(0, +e.target.value || 0)))} />
          </Field>
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={inBandOnly} disabled={!hasTraffic} onChange={(e) => setInBandOnly(e.target.checked)} />
          Seulement les sources entre {fmt.int(state.trafficMin)} et {fmt.int(state.trafficMax)} visites/mois (réglage de l&apos;étape 3)
        </label>

        {view === "sources" && (
          <>
            <p className="muted small">
              Une ligne par site source : <b>vendeurs à recruter</b>. Une source qui est une opportunité pour beaucoup de cibles
              fait des liens vers de nombreux sites de la niche : elle accepte probablement les articles sponsorisés ou partenariats.
              Calculé sur les couples affichés (filtres ci-dessus appliqués).
            </p>
            <p className="muted small">
              <b>Format probable</b> : déduit des liens que la source fait déjà vers la niche (adresse de la page, ancre, texte
              autour), d&apos;après les backlinks récupérés à l&apos;étape 4. Survolez le format pour le détail et l&apos;offre à proposer.
              Format connu pour <b>{formatCoverage}/{sourceRows.length}</b> sources
              {formatCoverage < sourceRows.length && " : pour les autres, récupérez à l'étape 4 les backlinks des sites de la niche liés (colonne « Lesquels » des couples)"}.
              Heuristique : à confirmer en ouvrant les exemples.
            </p>
            <div className="actions">
              <button className="btn sm" disabled={!pickSources.size} onClick={() => addToCrm("source", [...pickSources])}>
                Ajouter la sélection au CRM ({pickSources.size})
              </button>
              <button className="btn ghost sm" disabled={!sourceRows.length} onClick={() => addToCrm("source", sourceRows.map((r) => r.source))}>
                Tout ajouter ({sourceRows.length})
              </button>
              {crmMsg && <span className="ok-text small">{crmMsg}</span>}
            </div>
            <DataTable
              rows={sourceRows}
              rowKey={(r) => r.source}
              selected={pickSources}
              {...toggler(setPickSources)}
              rowClass={(r) => (bandOf(r.totalEtv) === "geant" || bandOf(r.totalEtv) === "petit" ? "dim" : undefined)}
              exportName={`sources-${state.niche || "niche"}`}
              columns={[
                { key: "source", label: "Source", render: (r) => <a href={`https://${r.source}`} target="_blank" rel="noreferrer noopener">{r.source}</a> },
                crmColumn("source", (r) => r.source),
                {
                  key: "format", label: "Format probable",
                  value: (r) => { const f = formats.get(r.source); return f ? FORMAT_LABEL[f.format] : ""; },
                  render: (r) => {
                    const f = formats.get(r.source);
                    if (!f) return <span className="muted" title="Aucun backlink de cette source dans les données de l'étape 4">–</span>;
                    const detail = (Object.entries(f.counts) as [LinkFormat, number][])
                      .sort((a, b) => b[1] - a[1])
                      .map(([k, n]) => `${FORMAT_LABEL[k]} : ${n}`).join("\n");
                    return (
                      <span className={`badge fmt-${f.format}`} title={`${FORMAT_OFFER[f.format]}\n\n${detail}\n\n${f.examples.join("\n")}`}>
                        {FORMAT_LABEL[f.format]}
                      </span>
                    );
                  },
                },
                {
                  key: "dofollow", label: "Dofollow", numeric: true,
                  value: (r) => { const d = formats.get(r.source)?.dofollowShare; return d == null ? null : Math.round(d * 100); },
                  render: (r) => { const d = formats.get(r.source)?.dofollowShare; return d == null ? "–" : `${Math.round(d * 100)} %`; },
                },
                { key: "observed", label: "Liens observés", numeric: true, value: (r) => formats.get(r.source)?.links ?? null, render: (r) => fmt.int(formats.get(r.source)?.links) },
                {
                  key: "example", label: "Exemple", value: (r) => formats.get(r.source)?.examples[0] ?? "",
                  render: (r) => {
                    const u = formats.get(r.source)?.examples[0];
                    return u ? <a href={u} target="_blank" rel="noreferrer noopener" title={u}>voir la page</a> : "–";
                  },
                },
                { key: "targetsCount", label: "Cibles possibles", numeric: true },
                { key: "targets", label: "Lesquelles", value: (r) => r.targets.join(", ") },
                { key: "peersCount", label: "Sites de la niche liés", numeric: true },
                { key: "backlinks", label: "Liens vers la niche", numeric: true, render: (r) => fmt.int(r.backlinks) },
                { key: "rank", label: "Rank", numeric: true },
                { key: "spamScore", label: "Spam", numeric: true },
                { key: "totalEtv", label: "Trafic", numeric: true, render: (r) => fmt.int(r.totalEtv) },
                { key: "band", label: "Taille", value: (r) => BAND_LABEL[bandOf(r.totalEtv)], render: (r) => <span className={`badge p-${bandOf(r.totalEtv) === "ok" ? "cible" : bandOf(r.totalEtv)}`}>{BAND_LABEL[bandOf(r.totalEtv)]}</span> },
              ]}
              empty="Aucune source avec ces filtres."
            />
          </>
        )}

        {view === "targets" && (
          <>
            <p className="muted small">
              Une ligne par cible : <b>acheteurs à démarcher</b>. Beaucoup de couples = beaucoup de sites qui font des liens vers
              ses concurrents mais pas vers elle. « Couples forts » : source liée à 3 pairs ou plus. Les domaines référents
              viennent du résumé de l&apos;étape 4 (cible et moyenne de ses pairs) : une cible en dessous de ses pairs a un retard à combler.
            </p>
            <div className="actions">
              <button className="btn sm" disabled={!pickTargets.size} onClick={() => addToCrm("cible", [...pickTargets])}>
                Ajouter la sélection au CRM ({pickTargets.size})
              </button>
              <button className="btn ghost sm" disabled={!targetRows.length} onClick={() => addToCrm("cible", targetRows.map((r) => r.target))}>
                Tout ajouter ({targetRows.length})
              </button>
              {crmMsg && <span className="ok-text small">{crmMsg}</span>}
            </div>
            <DataTable
              rows={targetRows}
              rowKey={(r) => r.target}
              selected={pickTargets}
              {...toggler(setPickTargets)}
              exportName={`cibles-${state.niche || "niche"}`}
              columns={[
                { key: "target", label: "Cible", render: (r) => <a href={`https://${r.target}`} target="_blank" rel="noreferrer noopener">{r.target}</a> },
                crmColumn("cible", (r) => r.target),
                { key: "pairs", label: "Couples (filtrés)", numeric: true },
                { key: "strong", label: "Couples forts", numeric: true },
                { key: "pairsTotal", label: "Couples (total)", numeric: true },
                { key: "bestSources", label: "Meilleures sources", value: (r) => r.bestSources.join(", ") },
                { key: "referring", label: "Domaines référents", numeric: true, render: (r) => fmt.int(r.referring ?? undefined) },
                { key: "peersReferring", label: "Moyenne des pairs", numeric: true, render: (r) => fmt.int(r.peersReferring ?? undefined) },
                {
                  key: "gap", label: "Écart", numeric: true,
                  value: (r) => (r.referring != null && r.peersReferring != null ? r.referring - r.peersReferring : null),
                  render: (r) => {
                    if (r.referring == null || r.peersReferring == null) return "–";
                    const d = r.referring - r.peersReferring;
                    return <span className={d < 0 ? "error-text" : "ok-text"}>{d > 0 ? "+" : ""}{fmt.int(d)}</span>;
                  },
                },
                { key: "method", label: "Calcul", value: (r) => (r.method ? `${r.method} · ${fmt.date(r.at)}` : "–") },
              ]}
              empty="Calculez des couples pour voir les cibles."
            />
          </>
        )}

        {view === "pairs" && <DataTable
          rows={shown}
          rowKey={pairKey}
          rowClass={(p) => (band(p) === "geant" || band(p) === "petit" ? "dim" : undefined)}
          exportName={`couples-${state.niche || "niche"}`}
          columns={[
            { key: "target", label: "Cible" },
            { key: "source", label: "Source", render: (p) => <a href={`https://${p.source}`} target="_blank" rel="noreferrer noopener">{p.source}</a> },
            { key: "peersCount", label: "Pairs liés", numeric: true },
            { key: "peers", label: "Lesquels", value: (p) => p.peers.join(", ") },
            { key: "rank", label: "Rank", numeric: true },
            { key: "backlinks", label: "Liens vers pairs", numeric: true, render: (p) => fmt.int(p.backlinks) },
            { key: "spamScore", label: "Spam", numeric: true },
            { key: "totalEtv", label: "Trafic source", numeric: true, render: (p) => fmt.int(p.totalEtv) },
            { key: "band", label: "Taille", value: (p) => BAND_LABEL[band(p)], render: (p) => <span className={`badge p-${band(p) === "ok" ? "cible" : band(p)}`}>{BAND_LABEL[band(p)]}</span> },
            {
              key: "method", label: "Méthode", value: (p) => p.method + (p.unverified ? " (lien existant non vérifié)" : ""),
              render: (p) => <span title={p.unverified ? "Méthode B : pas de domaines référents récupérés pour la cible, la source fait peut-être déjà un lien vers elle." : undefined}>{p.method}{p.unverified ? " ⚠" : ""}</span>,
            },
          ]}
          empty="Calculez les couples pour les voir ici."
        />}
      </div>

      {state.opportunities.length > 0 && (
        <details className="card">
          <summary className="muted">Ancien résultat (mode « mon site contre mes concurrents ») : {fmt.int(state.opportunities.length)} opportunités</summary>
          <DataTable
            rows={state.opportunities}
            rowKey={(o) => o.domain}
            exportName={`opportunites-${state.niche || "niche"}`}
            columns={[
              { key: "domain", label: "Site" },
              { key: "targetsCount", label: "Concurrents liés", numeric: true },
              { key: "linkedTargets", label: "Lesquels", value: (o) => o.linkedTargets.join(", ") },
              { key: "rank", label: "Rank", numeric: true },
              { key: "spamScore", label: "Spam", numeric: true },
            ]}
          />
        </details>
      )}
    </section>
  );
}
