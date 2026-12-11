"use client";

import { useMemo, useState } from "react";
import { useStore, type Competitor } from "./store";
import { DataTable, ErrorBox, Field, Progress, Stat, StepHeader } from "./ui";
import { useTrafficEstimator } from "./useTraffic";
import { chunk, fmt, normalizeDomain, parseList } from "@/lib/client";
import { DEFAULT_GENERALISTS, isExcluded } from "@/lib/generalists";
import { netlinkingScore, nicheShare, PROFILE_LABEL, profileOf, type Profile, type Thresholds } from "@/lib/netlinking";

export function useCandidates() {
  const { state } = useStore();
  return useMemo(
    () =>
      state.competitors.filter(
        (c) => !isExcluded(c.domain, state.exclusions) && c.keywordsCount >= state.minKeywords,
      ),
    [state.competitors, state.exclusions, state.minKeywords],
  );
}

const metricsOf = (c: Competitor) => ({
  nicheKeywords: c.keywordsCount,
  totalEtv: c.totalEtv,
  totalKeywords: c.totalKeywords,
  rank: c.rank,
});

const PROFILE_ORDER: Profile[] = ["cible", "generaliste", "petit", "geant", "inconnu"];

export default function Step3Cleanup() {
  const { state, update, call, busy, setBusy } = useStore();
  const candidates = useCandidates();
  const estimate = useTrafficEstimator();
  const [exclText, setExclText] = useState(state.exclusions.join("\n"));
  const [topN, setTopN] = useState(20);
  const [progress, setProgress] = useState({ done: 0, total: 0, label: "" });
  const [error, setError] = useState<string | null>(null);
  const [profileFilter, setProfileFilter] = useState<Profile | "all">("all");
  const selected = useMemo(() => new Set(state.selectedDomains), [state.selectedDomains]);

  const t: Thresholds = { trafficMin: state.trafficMin, trafficMax: state.trafficMax, minShare: state.minShare };

  const scored = useMemo(
    () =>
      candidates.map((c) => {
        const m = metricsOf(c);
        return { ...c, share: nicheShare(m), profile: profileOf(m, t), score: netlinkingScore(m, t) };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidates, state.trafficMin, state.trafficMax, state.minShare],
  );
  type Row = (typeof scored)[number];

  const counts = useMemo(() => {
    const m = Object.fromEntries(PROFILE_ORDER.map((p) => [p, 0])) as Record<Profile, number>;
    for (const r of scored) m[r.profile]++;
    return m;
  }, [scored]);

  const shown = profileFilter === "all" ? scored : scored.filter((r) => r.profile === profileFilter);
  const hasTraffic = scored.some((r) => r.totalEtv != null);
  const hasRanks = candidates.some((c) => c.rank != null);

  const saveExclusions = () =>
    update({ exclusions: [...new Set(parseList(exclText).map(normalizeDomain).filter(Boolean))] });

  const excludeDomains = (ds: string[]) => {
    const next = [...new Set([...state.exclusions, ...ds])];
    update((s) => ({ exclusions: next, selectedDomains: s.selectedDomains.filter((x) => !ds.includes(x)) }));
    setExclText(next.join("\n"));
  };

  const fetchTraffic = async () => {
    setError(null);
    setBusy("Estimation du trafic total des sites…");
    try {
      const traffic = await estimate(candidates.map((c) => c.domain), (done, total) =>
        setProgress({ done, total, label: "Trafic" }),
      );
      update((s) => ({
        competitors: s.competitors.map((c) => {
          const tr = traffic.get(c.domain);
          return tr ? { ...c, totalEtv: tr.etv, totalKeywords: tr.count } : c;
        }),
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const fetchRanks = async () => {
    const groups = chunk(candidates.map((c) => c.domain), 1000);
    setError(null);
    setBusy("Classement des domaines (bulk ranks)…");
    try {
      const ranks = new Map<string, number>();
      for (let i = 0; i < groups.length; i++) {
        const res = await call<any>("/v3/backlinks/bulk_ranks/live", { targets: groups[i] }, `Bulk ranks (${groups[i].length} cibles)`);
        for (const it of res[0]?.items ?? []) {
          if (it.target) ranks.set(normalizeDomain(it.target), it.rank ?? null);
        }
        setProgress({ done: i + 1, total: groups.length, label: "Rank" });
      }
      update((s) => ({
        competitors: s.competitors.map((c) => (ranks.has(c.domain) ? { ...c, rank: ranks.get(c.domain) } : c)),
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const selectTop = (by: "score" | "keywordsCount" | "rank") => {
    const pool = by === "score" ? scored.filter((r) => r.profile === "cible" || r.profile === "generaliste") : scored;
    const sorted = [...pool].sort((a, b) => ((b[by] ?? -1) as number) - ((a[by] ?? -1) as number));
    update({ selectedDomains: sorted.slice(0, topN).map((c) => c.domain) });
  };

  return (
    <section>
      <StepHeader n={3} title="Nettoyer et qualifier les domaines"
        endpoint="POST /v3/dataforseo_labs/google/bulk_traffic_estimation/live · /v3/backlinks/bulk_ranks/live">
        Exclusion des généralistes, puis qualification pour le netlinking : on écarte les sites géants
        (trop gros pour être pertinents ou accessibles) et les trop petits, et on privilégie les sites
        dont une bonne part des mots-clés concerne la niche.
      </StepHeader>

      <div className="grid-2">
        <div className="card">
          <h2>Domaines généralistes exclus</h2>
          <textarea rows={8} value={exclText} onChange={(e) => setExclText(e.target.value)} onBlur={saveExclusions} />
          <p className="hint">
            Un domaine par ligne ; les sous-domaines sont aussi exclus.{" "}
            <button className="link" onClick={() => { setExclText(DEFAULT_GENERALISTS.join("\n")); update({ exclusions: DEFAULT_GENERALISTS }); }}>
              Rétablir la liste par défaut
            </button>
          </p>
          <Field label="Nombre minimum de mots-clés de la niche positionnés">
            <input type="number" min={1} value={state.minKeywords} onChange={(e) => update({ minKeywords: Math.max(1, +e.target.value || 1) })} />
          </Field>
        </div>

        <div className="card">
          <h2>Pertinence netlinking</h2>
          <div className="form-grid">
            <Field label="Trafic total min. (visites/mois)">
              <input type="number" min={0} value={state.trafficMin} onChange={(e) => update({ trafficMin: Math.max(0, +e.target.value || 0) })} />
            </Field>
            <Field label="Trafic total max. (visites/mois)" hint="Au-delà : « trop gros ».">
              <input type="number" min={1} value={state.trafficMax} onChange={(e) => update({ trafficMax: Math.max(1, +e.target.value || 1) })} />
            </Field>
            <Field label="Part min. de mots-clés dans la niche (%)" hint="Spécialisation du site.">
              <input type="number" min={0} max={100} step={1} value={Math.round(state.minShare * 100)} onChange={(e) => update({ minShare: Math.min(1, Math.max(0, (+e.target.value || 0) / 100)) })} />
            </Field>
          </div>
          <div className="actions">
            <button className="btn primary" disabled={!!busy || !candidates.length} onClick={fetchTraffic}>
              Estimer le trafic total
            </button>
            <button className="btn" disabled={!!busy || !candidates.length} onClick={fetchRanks}>
              Ajouter le rank (autorité)
            </button>
            <span className="muted">{Math.ceil(candidates.length / 1000)} appel(s) chacun</span>
          </div>
          <Progress done={progress.done} total={progress.total} label={progress.label} />
          <p className="hint">
            Score 0–100 : 50 % spécialisation, 35 % trafic dans la fourchette, 15 % autorité (rank).
            Le trafic total est l'estimation DataForSEO pour le marché du projet, tous mots-clés confondus.
          </p>
        </div>
      </div>

      <ErrorBox error={error} />

      <div className="card">
        <div className="actions">
          <h2 className="grow">Candidats</h2>
        </div>
        {hasTraffic && (
          <div className="profile-tiles">
            <button className={`profile-tile ${profileFilter === "all" ? "on" : ""}`} onClick={() => setProfileFilter("all")}>
              <span className="stat-value">{fmt.int(scored.length)}</span>
              <span className="stat-label">Tous</span>
            </button>
            {PROFILE_ORDER.filter((p) => counts[p]).map((p) => (
              <button key={p} className={`profile-tile p-${p} ${profileFilter === p ? "on" : ""}`} onClick={() => setProfileFilter(p)}>
                <span className="stat-value">{fmt.int(counts[p])}</span>
                <span className="stat-label">{PROFILE_LABEL[p]}</span>
              </button>
            ))}
          </div>
        )}
        {!hasTraffic && (
          <div className="stats">
            <Stat label="Domaines bruts" value={fmt.int(state.competitors.length)} />
            <Stat label="Candidats" value={fmt.int(candidates.length)} />
            <Stat label="Sélectionnés" value={fmt.int(state.selectedDomains.length)} />
          </div>
        )}

        <div className="actions">
          <input type="number" className="narrow" min={1} value={topN} onChange={(e) => setTopN(Math.max(1, +e.target.value || 1))} aria-label="Nombre de domaines" />
          <button className="btn ghost" disabled={!hasTraffic} onClick={() => selectTop("score")} title="Parmi les sites dans la fourchette de trafic">Sélectionner le top par score</button>
          <button className="btn ghost" disabled={!candidates.length} onClick={() => selectTop("keywordsCount")}>… par mots-clés</button>
          <button className="btn ghost" disabled={!hasRanks} onClick={() => selectTop("rank")}>… par rank</button>
          <button className="btn ghost" disabled={!state.selectedDomains.length} onClick={() => update({ selectedDomains: [] })}>Vider ({state.selectedDomains.length})</button>
          {counts.geant > 0 && (
            <button className="btn ghost" onClick={() => excludeDomains(scored.filter((r) => r.profile === "geant").map((r) => r.domain))}>
              {counts.geant > 1 ? `Exclure les ${counts.geant} sites trop gros` : "Exclure le site trop gros"}
            </button>
          )}
        </div>

        <DataTable<Row>
          rows={shown}
          rowKey={(c) => c.domain}
          exportName={`domaines-qualifies-${state.niche || "niche"}`}
          selected={selected}
          onToggle={(k, on) => update((s) => ({ selectedDomains: on ? [...s.selectedDomains, k] : s.selectedDomains.filter((x) => x !== k) }))}
          onToggleAll={(keys, on) =>
            update((s) => ({
              selectedDomains: on ? [...new Set([...s.selectedDomains, ...keys])] : s.selectedDomains.filter((x) => !keys.includes(x)),
            }))
          }
          rowClass={(r) => (r.profile === "geant" || r.profile === "petit" ? "dim" : undefined)}
          columns={[
            { key: "domain", label: "Domaine", render: (c) => <a href={`https://${c.domain}`} target="_blank" rel="noreferrer noopener">{c.domain}</a> },
            { key: "score", label: "Score", numeric: true, render: (c) => (c.score == null ? "–" : <b>{c.score}</b>) },
            { key: "profile", label: "Profil", value: (c) => PROFILE_LABEL[c.profile], render: (c) => <span className={`badge p-${c.profile}`}>{PROFILE_LABEL[c.profile]}</span> },
            { key: "keywordsCount", label: "Mots-clés niche", numeric: true, render: (c) => fmt.int(c.keywordsCount) },
            { key: "share", label: "Part niche", numeric: true, render: (c) => (c.share == null ? "–" : `${fmt.dec(c.share * 100)} %`) },
            { key: "etv", label: "Trafic niche", numeric: true, render: (c) => fmt.int(c.etv) },
            { key: "totalEtv", label: "Trafic total", numeric: true, render: (c) => fmt.int(c.totalEtv) },
            { key: "totalKeywords", label: "Mots-clés total", numeric: true, render: (c) => fmt.int(c.totalKeywords) },
            { key: "avgPosition", label: "Pos. moy.", numeric: true, render: (c) => fmt.dec(c.avgPosition) },
            { key: "rank", label: "Rank", numeric: true, render: (c) => fmt.int(c.rank) },
            { key: "x", label: "", render: (c) => <button className="btn ghost sm" onClick={() => excludeDomains([c.domain])} title="Ajouter aux généralistes">Exclure</button> },
          ]}
          empty="Aucun candidat : lancez l'étape 2 ou baissez le seuil de mots-clés."
        />
      </div>
    </section>
  );
}
