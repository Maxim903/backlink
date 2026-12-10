"use client";

import { useMemo, useState } from "react";
import { useStore } from "./store";
import { DataTable, ErrorBox, Field, Progress, Stat, StepHeader } from "./ui";
import { chunk, fmt, normalizeDomain, parseList } from "@/lib/client";
import { DEFAULT_GENERALISTS, isExcluded } from "@/lib/generalists";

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

export default function Step3Cleanup() {
  const { state, update, call, busy, setBusy } = useStore();
  const candidates = useCandidates();
  const [exclText, setExclText] = useState(state.exclusions.join("\n"));
  const [topN, setTopN] = useState(20);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const selected = useMemo(() => new Set(state.selectedDomains), [state.selectedDomains]);

  const saveExclusions = () =>
    update({ exclusions: [...new Set(parseList(exclText).map(normalizeDomain).filter(Boolean))] });

  const excludeDomain = (d: string) => {
    const next = [...state.exclusions, d];
    update((s) => ({ exclusions: next, selectedDomains: s.selectedDomains.filter((x) => x !== d) }));
    setExclText(next.join("\n"));
  };

  const fetchRanks = async () => {
    const groups = chunk(candidates.map((c) => c.domain), 1000);
    setError(null);
    setProgress({ done: 0, total: groups.length });
    setBusy("Classement des domaines (bulk ranks)…");
    try {
      const ranks = new Map<string, number>();
      for (let i = 0; i < groups.length; i++) {
        const res = await call<any>("/v3/backlinks/bulk_ranks/live", { targets: groups[i] }, `Bulk ranks (${groups[i].length} cibles)`);
        for (const it of res[0]?.items ?? []) {
          if (it.target) ranks.set(normalizeDomain(it.target), it.rank ?? null);
        }
        setProgress({ done: i + 1, total: groups.length });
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

  const selectTop = (by: "keywordsCount" | "rank") => {
    const sorted = [...candidates].sort((a, b) => ((b[by] ?? -1) as number) - ((a[by] ?? -1) as number));
    update({ selectedDomains: sorted.slice(0, topN).map((c) => c.domain) });
  };

  const hasRanks = candidates.some((c) => c.rank != null);

  return (
    <section>
      <StepHeader n={3} title="Nettoyer la liste de domaines" endpoint="POST /v3/backlinks/bulk_ranks/live (optionnel)">
        Dédoublonnage (automatique à l'étape 2), exclusion des généralistes, conservation des spécialistes
        présents sur beaucoup de mots-clés, puis sélection des domaines à analyser.
      </StepHeader>

      <div className="grid-2">
        <div className="card">
          <h2>Domaines généralistes exclus</h2>
          <textarea rows={10} value={exclText} onChange={(e) => setExclText(e.target.value)} onBlur={saveExclusions} />
          <p className="hint">
            Un domaine par ligne ; les sous-domaines sont aussi exclus.{" "}
            <button className="link" onClick={() => { setExclText(DEFAULT_GENERALISTS.join("\n")); update({ exclusions: DEFAULT_GENERALISTS }); }}>
              Rétablir la liste par défaut
            </button>
          </p>
        </div>
        <div className="card">
          <h2>Spécialistes</h2>
          <Field label="Nombre minimum de mots-clés positionnés">
            <input type="number" min={1} value={state.minKeywords} onChange={(e) => update({ minKeywords: Math.max(1, +e.target.value || 1) })} />
          </Field>
          <div className="stats">
            <Stat label="Domaines bruts" value={fmt.int(state.competitors.length)} />
            <Stat label="Candidats" value={fmt.int(candidates.length)} />
            <Stat label="Sélectionnés" value={fmt.int(state.selectedDomains.length)} />
          </div>
          <div className="actions">
            <button className="btn" disabled={!!busy || !candidates.length} onClick={fetchRanks}>
              Classer par force (bulk ranks)
            </button>
            <span className="muted">{Math.ceil(candidates.length / 1000)} appel(s)</span>
          </div>
          <Progress {...progress} label="Appels" />
          <div className="actions">
            <input type="number" className="narrow" min={1} value={topN} onChange={(e) => setTopN(Math.max(1, +e.target.value || 1))} aria-label="Nombre de domaines" />
            <button className="btn ghost" disabled={!candidates.length} onClick={() => selectTop("keywordsCount")}>Sélectionner le top par mots-clés</button>
            <button className="btn ghost" disabled={!hasRanks} onClick={() => selectTop("rank")}>… par rank</button>
            <button className="btn ghost" disabled={!state.selectedDomains.length} onClick={() => update({ selectedDomains: [] })}>Vider</button>
          </div>
        </div>
      </div>

      <ErrorBox error={error} />

      <div className="card">
        <h2>Candidats</h2>
        <DataTable
          rows={candidates}
          rowKey={(c) => c.domain}
          exportName={`domaines-nettoyes-${state.niche || "niche"}`}
          selected={selected}
          onToggle={(k, on) => update((s) => ({ selectedDomains: on ? [...s.selectedDomains, k] : s.selectedDomains.filter((x) => x !== k) }))}
          onToggleAll={(keys, on) =>
            update((s) => ({
              selectedDomains: on ? [...new Set([...s.selectedDomains, ...keys])] : s.selectedDomains.filter((x) => !keys.includes(x)),
            }))
          }
          columns={[
            { key: "domain", label: "Domaine" },
            { key: "keywordsCount", label: "Mots-clés", numeric: true, render: (c) => fmt.int(c.keywordsCount) },
            { key: "avgPosition", label: "Position moy.", numeric: true, render: (c) => fmt.dec(c.avgPosition) },
            { key: "etv", label: "Trafic estimé", numeric: true, render: (c) => fmt.int(c.etv) },
            { key: "rank", label: "Rank", numeric: true, render: (c) => fmt.int(c.rank) },
            { key: "x", label: "", render: (c) => <button className="btn ghost sm" onClick={() => excludeDomain(c.domain)} title="Ajouter aux généralistes">Exclure</button> },
          ]}
          empty="Aucun candidat : lancez l'étape 2 ou baissez le seuil de mots-clés."
        />
      </div>
    </section>
  );
}
