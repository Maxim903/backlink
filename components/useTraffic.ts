"use client";

import { useStore } from "./store";
import { chunk, normalizeDomain } from "@/lib/client";

export interface Traffic { etv: number | null; count: number | null }

/** Trafic organique total estimé des domaines (bulk_traffic_estimation, 1 000 cibles par appel). */
export function useTrafficEstimator() {
  const { state, call } = useStore();
  return async (domains: string[], onProgress?: (done: number, total: number) => void) => {
    const groups = chunk([...new Set(domains)], 1000);
    const out = new Map<string, Traffic>();
    for (let i = 0; i < groups.length; i++) {
      const res = await call<any>(
        "/v3/dataforseo_labs/google/bulk_traffic_estimation/live",
        {
          targets: groups[i],
          location_code: state.locationCode,
          language_code: state.languageCode,
          item_types: ["organic"],
        },
        `Trafic total de ${groups[i].length} sites`,
      );
      for (const it of res[0]?.items ?? []) {
        const d = normalizeDomain(String(it.target ?? ""));
        if (d) out.set(d, { etv: it.metrics?.organic?.etv ?? 0, count: it.metrics?.organic?.count ?? 0 });
      }
      onProgress?.(i + 1, groups.length);
    }
    // Un domaine absent de la réponse n'a pas de trafic connu dans la base : on note 0.
    for (const d of domains) if (!out.has(d)) out.set(d, { etv: 0, count: 0 });
    return out;
  };
}
