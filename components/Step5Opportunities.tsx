"use client";

import { useMemo, useState } from "react";
import { useStore, type Opportunity } from "./store";
import { DataTable, ErrorBox, Field, StepHeader } from "./ui";
import { fmt, normalizeDomain } from "@/lib/client";
import { useTrafficEstimator } from "./useTraffic";

const MAX_TARGETS = 20;

export default function Step5Opportunities() {
  const { state, update, call, busy, setBusy } = useStore();
  const [limit, setLimit] = useState(500);
  const [intersectionMode, setIntersectionMode] = useState<"all" | "partial">("partial");
  const [minTargets, setMinTargets] = useState(2);
  const [excludeExisting, setExcludeExisting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inBandOnly, setInBandOnly] = useState(false);
  const estimate = useTrafficEstimator();

  const band = (o: Opportunity) =>
    o.totalEtv == null ? "inconnu" : o.totalEtv > state.trafficMax ? "geant" : o.totalEtv < state.trafficMin ? "petit" : "ok";
  const BAND_LABEL: Record<string, string> = { ok: "Dans la fourchette", geant: "Trop gros", petit: "Trop petit", inconnu: "–" };

  const fetchTraffic = async () => {
    setError(null);
    setBusy("Estimation du trafic des sites sources…");
    try {
      const traffic = await estimate(state.opportunities.map((o) => o.domain));
      update((s) => ({
        opportunities: s.opportunities.map((o) => {
          const t = traffic.get(o.domain);
          return t ? { ...o, totalEtv: t.etv, totalKeywords: t.count } : o;
        }),
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const targets = state.opportunityTargets.length
    ? state.opportunityTargets
    : state.selectedDomains.slice(0, MAX_TARGETS);
  const chosen = useMemo(() => new Set(targets), [targets]);

  const toggleTarget = (d: string) => {
    const next = chosen.has(d) ? targets.filter((t) => t !== d) : [...targets, d].slice(0, MAX_TARGETS);
    update({ opportunityTargets: next });
  };

  const run = async () => {
    if (targets.length < 2) return;
    setError(null);
    setBusy("Recherche des opportunités…");
    const me = normalizeDomain(state.myDomain);
    const task: Record<string, unknown> = {
      targets: Object.fromEntries(targets.map((t, i) => [String(i + 1), t])),
      intersection_mode: intersectionMode,
      limit,
    };
    if (me && excludeExisting) task.exclude_targets = [me];
    try {
      const res = await call<any>("/v3/backlinks/domain_intersection/live", task, `Intersection de ${targets.length} concurrents`);
      const targetSet = new Set(targets);
      const opportunities: Opportunity[] = (res[0]?.items ?? [])
        .map((it: any) => {
          const inter = it.domain_intersection ?? {};
          const linked: string[] = [];
          let domain = "";
          let backlinks = 0;
          let rank: number | null = null;
          let spam: number | null = null;
          for (const [idx, entry] of Object.entries<any>(inter)) {
            if (!entry) continue;
            linked.push(targets[Number(idx) - 1] ?? idx);
            // Le domaine référent est le champ qui ne correspond pas à l'une des cibles.
            const candidate = [entry.domain, entry.referring_domain, entry.target]
              .map((v) => (typeof v === "string" ? normalizeDomain(v) : ""))
              .find((v) => v && !targetSet.has(v));
            if (candidate) domain = candidate;
            backlinks += Number(entry.backlinks ?? 0);
            if (typeof entry.rank === "number") rank = Math.max(rank ?? 0, entry.rank);
            if (typeof entry.backlinks_spam_score === "number") spam = Math.max(spam ?? 0, entry.backlinks_spam_score);
          }
          return { domain, linkedTargets: linked, targetsCount: linked.length, backlinks, rank, spamScore: spam };
        })
        .filter((o: Opportunity) => o.domain);
      update({ opportunities });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const shown = state.opportunities.filter(
    (o) => o.targetsCount >= minTargets && (!inBandOnly || band(o) === "ok"),
  );
  const hasTraffic = state.opportunities.some((o) => o.totalEtv != null);

  return (
    <section>
      <StepHeader n={5} title="Opportunités de liens" endpoint="POST /v3/backlinks/domain_intersection/live">
        Les sites qui font des liens vers plusieurs concurrents mais pas vers vous : vos meilleures pistes de backlinks.
      </StepHeader>

      <div className="card">
        <div className="form-grid">
          <Field label="Votre site" hint="Exclu des résultats (exclude_targets).">
            <input value={state.myDomain} onChange={(e) => update({ myDomain: e.target.value })} placeholder="votresite.fr" />
          </Field>
          <Field label="Mode d'intersection" hint="partial : au moins un concurrent ; all : tous les concurrents.">
            <select value={intersectionMode} onChange={(e) => setIntersectionMode(e.target.value as any)}>
              <option value="partial">partial</option>
              <option value="all">all</option>
            </select>
          </Field>
          <Field label="Résultats (limit)">
            <input type="number" min={1} max={1000} value={limit} onChange={(e) => setLimit(Math.min(1000, Math.max(1, +e.target.value || 1)))} />
          </Field>
          <Field label="Concurrents liés minimum" hint="Filtre d'affichage.">
            <input type="number" min={1} max={MAX_TARGETS} value={minTargets} onChange={(e) => setMinTargets(Math.max(1, +e.target.value || 1))} />
          </Field>
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={excludeExisting} onChange={(e) => setExcludeExisting(e.target.checked)} />
          Exclure les sites qui font déjà un lien vers votre site
        </label>

        <h2 className="mt">Concurrents ciblés ({targets.length}/{MAX_TARGETS})</h2>
        {state.selectedDomains.length === 0 ? (
          <p className="muted">Sélectionnez des domaines à l'étape 3.</p>
        ) : (
          <div className="chips">
            {state.selectedDomains.map((d) => (
              <button key={d} className={`chip toggle ${chosen.has(d) ? "on" : ""}`} onClick={() => toggleTarget(d)}>
                {d}
              </button>
            ))}
          </div>
        )}
        <div className="actions">
          <button className="btn primary" disabled={!!busy || targets.length < 2} onClick={run}>
            Trouver les opportunités
          </button>
          <span className="muted">1 appel · 2 concurrents minimum</span>
        </div>
      </div>

      <ErrorBox error={error} />

      <div className="card">
        <div className="actions">
          <button className="btn" disabled={!!busy || !state.opportunities.length} onClick={fetchTraffic}>
            Estimer le trafic des sites
          </button>
          <span className="muted">{Math.ceil(state.opportunities.length / 1000)} appel(s)</span>
          <label className="checkbox">
            <input type="checkbox" checked={inBandOnly} disabled={!hasTraffic} onChange={(e) => setInBandOnly(e.target.checked)} />
            Seulement les sites entre {fmt.int(state.trafficMin)} et {fmt.int(state.trafficMax)} visites/mois (réglage de l'étape 3)
          </label>
        </div>
        <DataTable
          rows={shown}
          rowClass={(o) => (band(o) === "geant" || band(o) === "petit" ? "dim" : undefined)}
          rowKey={(o) => o.domain}
          exportName={`opportunites-${state.niche || "niche"}`}
          columns={[
            { key: "domain", label: "Site", render: (o) => <a href={`https://${o.domain}`} target="_blank" rel="noreferrer noopener">{o.domain}</a> },
            { key: "targetsCount", label: "Concurrents liés", numeric: true },
            { key: "linkedTargets", label: "Lesquels", value: (o) => o.linkedTargets.join(", ") },
            { key: "rank", label: "Rank", numeric: true },
            { key: "backlinks", label: "Liens vers concurrents", numeric: true, render: (o) => fmt.int(o.backlinks) },
            { key: "spamScore", label: "Spam", numeric: true },
            { key: "totalEtv", label: "Trafic total", numeric: true, render: (o) => fmt.int(o.totalEtv) },
            { key: "band", label: "Taille", value: (o) => BAND_LABEL[band(o)], render: (o) => <span className={`badge p-${band(o) === "ok" ? "cible" : band(o)}`}>{BAND_LABEL[band(o)]}</span> },
          ]}
          empty="Lancez la recherche pour voir les opportunités."
        />
      </div>
    </section>
  );
}
