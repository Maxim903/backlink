"use client";

import { useState } from "react";
import { useStore, type Competitor } from "./store";
import { useFilteredKeywords } from "./Step1Keywords";
import { DataTable, ErrorBox, Field, Progress, Stat, StepHeader } from "./ui";
import { chunk, fmt } from "@/lib/client";

interface Acc extends Competitor { posWeight: number }

export default function Step2Competitors() {
  const { state, update, call, busy, setBusy } = useStore();
  const keywords = useFilteredKeywords();
  const [batchSize, setBatchSize] = useState(200);
  const [limit, setLimit] = useState(500);
  const [maxKeywords, setMaxKeywords] = useState(1000);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);

  // Les mots-clés les plus recherchés d'abord.
  const pool = [...keywords].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)).slice(0, maxKeywords);
  const batches = chunk(pool.map((k) => k.keyword), batchSize);

  const run = async () => {
    if (!batches.length) return;
    setError(null);
    setProgress({ done: 0, total: batches.length });
    setBusy("Recherche des domaines concurrents…");
    const acc = new Map<string, Acc>();
    const flush = () =>
      [...acc.values()]
        .map(({ posWeight, ...c }) => ({
          ...c,
          avgPosition: posWeight ? (c.avgPosition ?? 0) / posWeight : null,
        }))
        .sort((a, b) => b.keywordsCount - a.keywordsCount);

    try {
      for (let i = 0; i < batches.length; i++) {
        const res = await call<any>(
          "/v3/dataforseo_labs/google/serp_competitors/live",
          {
            keywords: batches[i],
            location_code: state.locationCode,
            language_code: state.languageCode,
            item_types: ["organic"],
            limit,
          },
          `SERP Competitors lot ${i + 1}/${batches.length} (${batches[i].length} mots-clés)`,
        );
        for (const it of res[0]?.items ?? []) {
          const domain = String(it.domain ?? "").replace(/^www\./, "").toLowerCase();
          if (!domain) continue;
          const n = Number(it.keywords_count ?? 0);
          const cur = acc.get(domain) ?? { domain, keywordsCount: 0, avgPosition: 0, etv: 0, visibility: 0, posWeight: 0 };
          cur.keywordsCount += n;
          cur.etv += Number(it.etv ?? 0);
          cur.visibility += Number(it.visibility ?? 0);
          if (typeof it.avg_position === "number" && n > 0) {
            // Somme pondérée, divisée à la fin -> position moyenne sur l'ensemble des lots.
            cur.avgPosition = (cur.avgPosition ?? 0) + it.avg_position * n;
            cur.posWeight += n;
          }
          acc.set(domain, cur);
        }
        setProgress({ done: i + 1, total: batches.length });
      }
      update((s) => {
        // Conserve les mesures déjà payées (rank, trafic total) des domaines retrouvés.
        const prev = new Map(s.competitors.map((c) => [c.domain, c]));
        return {
          competitors: flush().map((c) => {
            const p = prev.get(c.domain);
            return { ...c, rank: p?.rank ?? null, totalEtv: p?.totalEtv, totalKeywords: p?.totalKeywords };
          }),
        };
      });
    } catch (e) {
      setError((e as Error).message);
      if (acc.size) update({ competitors: flush() });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section>
      <StepHeader n={2} title="Des mots-clés aux domaines" endpoint="POST /v3/dataforseo_labs/google/serp_competitors/live">
        Envoie les mots-clés conservés par lots et agrège les domaines qui se positionnent dessus
        (position moyenne, visibilité, trafic estimé). Données issues de la base DataForSEO.
      </StepHeader>

      <div className="card">
        <div className="form-grid">
          <Field label="Mots-clés disponibles" hint="Après le nettoyage de l'étape 1.">
            <div className="readonly">{fmt.int(keywords.length)}</div>
          </Field>
          <Field label="Mots-clés envoyés (max)" hint="Les plus gros volumes d'abord.">
            <input type="number" min={1} value={maxKeywords} onChange={(e) => setMaxKeywords(Math.max(1, +e.target.value || 1))} />
          </Field>
          <Field label="Mots-clés par lot" hint="Vérifiez la limite actuelle dans la doc (200 à ce jour).">
            <input type="number" min={1} max={1000} value={batchSize} onChange={(e) => setBatchSize(Math.max(1, +e.target.value || 1))} />
          </Field>
          <Field label="Domaines par lot (limit)">
            <input type="number" min={1} max={1000} value={limit} onChange={(e) => setLimit(Math.min(1000, Math.max(1, +e.target.value || 1)))} />
          </Field>
        </div>
        <div className="actions">
          <button className="btn primary" disabled={!!busy || !batches.length} onClick={run}>
            Trouver les domaines
          </button>
          <span className="muted">{batches.length} lot(s) de {batchSize} mots-clés = {batches.length} appel(s)</span>
        </div>
        <Progress {...progress} label="Lots" />
      </div>

      <ErrorBox error={error} />

      <div className="card">
        <div className="stats">
          <Stat label="Domaines trouvés" value={fmt.int(state.competitors.length)} />
          <Stat label="Mots-clés analysés" value={fmt.int(Math.min(keywords.length, maxKeywords))} />
        </div>
        <DataTable
          rows={state.competitors}
          rowKey={(c) => c.domain}
          exportName={`domaines-${state.niche || "niche"}`}
          columns={[
            { key: "domain", label: "Domaine" },
            { key: "keywordsCount", label: "Mots-clés positionnés", numeric: true, render: (c) => fmt.int(c.keywordsCount) },
            { key: "avgPosition", label: "Position moy.", numeric: true, render: (c) => fmt.dec(c.avgPosition) },
            { key: "visibility", label: "Visibilité", numeric: true, render: (c) => fmt.dec(c.visibility, 2) },
            { key: "etv", label: "Trafic estimé", numeric: true, render: (c) => fmt.int(c.etv) },
          ]}
          empty="Lancez la recherche pour voir les domaines."
        />
      </div>
    </section>
  );
}
