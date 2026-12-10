"use client";

import { useMemo, useState } from "react";
import { useStore, type Keyword } from "./store";
import { DataTable, ErrorBox, Field, Progress, Stat, StepHeader } from "./ui";
import { chunk, fmt, parseList } from "@/lib/client";

export function useFilteredKeywords() {
  const { state } = useStore();
  return useMemo(() => {
    const terms = parseList(state.kwExcludeTerms).map((t) => t.toLowerCase());
    const removed = new Set(state.kwRemoved);
    return state.keywords.filter(
      (k) =>
        (k.volume ?? 0) >= state.kwMinVolume &&
        !removed.has(k.keyword) &&
        !terms.some((t) => k.keyword.toLowerCase().includes(t)),
    );
  }, [state.keywords, state.kwMinVolume, state.kwExcludeTerms, state.kwRemoved]);
}

export default function Step1Keywords() {
  const { state, update, call, busy, setBusy } = useStore();
  const [limit, setLimit] = useState(1000);
  const [pages, setPages] = useState(1);
  const [separate, setSeparate] = useState(true);
  const [serverMinVolume, setServerMinVolume] = useState(10);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const kept = useFilteredKeywords();

  const run = async () => {
    if (!state.categories.length) return;
    setError(null);
    // 20 catégories max par requête ; en mode "séparé", une requête par catégorie.
    const groups = separate ? state.categories.map((c) => [c.code]) : chunk(state.categories.map((c) => c.code), 20);
    const total = groups.length * pages;
    setProgress({ done: 0, total });
    setBusy("Récupération des mots-clés…");

    const byKeyword = new Map<string, Keyword>();
    let done = 0;
    try {
      for (const codes of groups) {
        for (let page = 0; page < pages; page++) {
          const task: Record<string, unknown> = {
            category_codes: codes,
            location_code: state.locationCode,
            language_code: state.languageCode,
            limit,
            offset: page * limit,
            order_by: ["keyword_info.search_volume,desc"],
          };
          if (serverMinVolume > 0) task.filters = ["keyword_info.search_volume", ">=", serverMinVolume];
          const res = await call<any>(
            "/v3/dataforseo_labs/google/keywords_for_categories/live",
            task,
            `Mots-clés catégories ${codes.join(",")} (page ${page + 1})`,
          );
          const r = res[0];
          const items: any[] = r?.items ?? [];
          for (const it of items) {
            const kw = String(it.keyword ?? "").trim();
            if (!kw || byKeyword.has(kw)) continue;
            byKeyword.set(kw, {
              keyword: kw,
              volume: it.keyword_info?.search_volume ?? null,
              cpc: it.keyword_info?.cpc ?? null,
              competition: it.keyword_info?.competition ?? null,
              difficulty: it.keyword_properties?.keyword_difficulty ?? null,
              intent: it.search_intent_info?.main_intent ?? null,
              category: codes.length === 1 ? codes[0] : null,
            });
          }
          done++;
          setProgress({ done, total });
          const totalCount = r?.total_count ?? 0;
          if (items.length < limit || (page + 1) * limit >= totalCount) {
            done += pages - page - 1;
            setProgress({ done, total });
            break;
          }
        }
      }
      update({ keywords: [...byKeyword.values()].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)), kwRemoved: [] });
    } catch (e) {
      setError((e as Error).message);
      if (byKeyword.size) update({ keywords: [...byKeyword.values()] });
    } finally {
      setBusy(null);
    }
  };

  const removed = useMemo(() => new Set(state.kwRemoved), [state.kwRemoved]);
  const keptSet = useMemo(() => new Set(kept.map((k) => k.keyword)), [kept]);
  const totalVolume = kept.reduce((s, k) => s + (k.volume ?? 0), 0);

  return (
    <section>
      <StepHeader n={1} title="De la niche aux mots-clés" endpoint="POST /v3/dataforseo_labs/google/keywords_for_categories/live">
        Récupère les mots-clés des catégories retenues, triés par volume, puis filtrez ceux sans volume ou hors sujet.
      </StepHeader>

      <div className="card">
        <div className="form-grid">
          <Field label="Catégories" hint="Définies à l'étape 0.">
            <div className="readonly">{state.categories.map((c) => c.code).join(", ") || "—"}</div>
          </Field>
          <Field label="Mots-clés par page (limit)" hint="1 000 max par appel.">
            <input type="number" min={1} max={1000} value={limit} onChange={(e) => setLimit(Math.min(1000, Math.max(1, +e.target.value || 1)))} />
          </Field>
          <Field label="Pages (offset)" hint="Nombre d'appels par groupe de catégories.">
            <input type="number" min={1} max={50} value={pages} onChange={(e) => setPages(Math.max(1, +e.target.value || 1))} />
          </Field>
          <Field label="Volume minimum (filtre API)" hint="0 pour désactiver.">
            <input type="number" min={0} value={serverMinVolume} onChange={(e) => setServerMinVolume(Math.max(0, +e.target.value || 0))} />
          </Field>
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={separate} onChange={(e) => setSeparate(e.target.checked)} />
          Une requête par catégorie (union des résultats). Décochez pour envoyer jusqu'à 20 catégories ensemble.
        </label>
        <div className="actions">
          <button className="btn primary" disabled={!!busy || !state.categories.length} onClick={run}>
            Récupérer les mots-clés
          </button>
          <span className="muted">
            ≈ {(separate ? state.categories.length : Math.ceil(state.categories.length / 20)) * pages} appel(s) au maximum
          </span>
        </div>
        <Progress {...progress} label="Appels" />
      </div>

      <ErrorBox error={error} />

      <div className="card">
        <h2>Nettoyage</h2>
        <div className="form-grid">
          <Field label="Volume minimum conservé">
            <input type="number" min={0} value={state.kwMinVolume} onChange={(e) => update({ kwMinVolume: Math.max(0, +e.target.value || 0) })} />
          </Field>
          <Field label="Exclure les mots-clés contenant" hint="Termes séparés par des virgules (marques, hors sujet…).">
            <input value={state.kwExcludeTerms} onChange={(e) => update({ kwExcludeTerms: e.target.value })} placeholder="gratuit, streaming, …" />
          </Field>
        </div>
        <div className="stats">
          <Stat label="Mots-clés récupérés" value={fmt.int(state.keywords.length)} />
          <Stat label="Mots-clés conservés" value={fmt.int(kept.length)} />
          <Stat label="Volume mensuel cumulé" value={fmt.int(totalVolume)} />
        </div>
      </div>

      <div className="card">
        <DataTable
          rows={state.keywords}
          rowKey={(k) => k.keyword}
          exportName={`mots-cles-${state.niche || "niche"}`}
          rowClass={(k) => (keptSet.has(k.keyword) ? undefined : "dim")}
          columns={[
            { key: "keyword", label: "Mot-clé" },
            { key: "volume", label: "Volume", numeric: true, render: (k) => fmt.int(k.volume) },
            { key: "cpc", label: "CPC", numeric: true, render: (k) => fmt.dec(k.cpc, 2) },
            { key: "competition", label: "Concurrence", numeric: true, render: (k) => fmt.dec(k.competition, 2) },
            { key: "difficulty", label: "Difficulté", numeric: true },
            { key: "intent", label: "Intention" },
            {
              key: "keep", label: "Garder",
              value: (k) => (removed.has(k.keyword) ? "non" : "oui"),
              render: (k) => (
                <input
                  type="checkbox"
                  checked={!removed.has(k.keyword)}
                  onChange={(e) =>
                    update((s) => ({
                      kwRemoved: e.target.checked ? s.kwRemoved.filter((x) => x !== k.keyword) : [...s.kwRemoved, k.keyword],
                    }))
                  }
                  aria-label={`Garder ${k.keyword}`}
                />
              ),
            },
          ]}
          empty="Lancez la récupération pour voir les mots-clés."
        />
      </div>
    </section>
  );
}
