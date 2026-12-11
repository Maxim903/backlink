// Transforme une réponse DataForSEO en lignes pour les tables BigQuery (voir bigquery/schema.sql).
// Chaque ligne garde l'élément complet dans la colonne JSON `item`.

export interface Base { request_id: string; run_id: string | null; niche: string | null; fetched_at: string }
type Row = Record<string, unknown>;

const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);
const float = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const bool = (v: unknown) => (typeof v === "boolean" ? v : null);
const ints = (v: unknown) => (Array.isArray(v) ? v.map(int).filter((x): x is number => x !== null) : []);
const strs = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
const domainOf = (s: unknown) =>
  typeof s === "string" ? s.toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/^www\./, "") : "";

/** Renvoie { nom_de_table: lignes } pour un appel. */
export function flatten(endpoint: string, task: any, result: any[] | null, base: Base): Record<string, Row[]> {
  const r0 = result?.[0] ?? {};
  const items: any[] = Array.isArray(r0.items) ? r0.items : [];
  const market = { location_code: int(task?.location_code), language_code: str(task?.language_code) };

  switch (endpoint) {
    case "/v3/dataforseo_labs/categories":
      return {
        google_categories: (result ?? []).map((c: any) => ({
          ...base,
          category_code: int(c.category_code),
          category_name: str(c.category_name),
          category_code_parent: int(c.category_code_parent),
        })),
      };

    case "/v3/dataforseo_labs/google/categories_for_domain/live":
      return {
        domain_categories: items.map((it) => {
          const path = ints(it.categories ?? (it.category_code != null ? [it.category_code] : []));
          return {
            ...base, ...market,
            target: str(task?.target),
            category_path: path,
            category_code: path.length ? path[path.length - 1] : null,
            organic_count: int(it.metrics?.organic?.count),
            organic_etv: float(it.metrics?.organic?.etv),
            item: it,
          };
        }),
      };

    case "/v3/dataforseo_labs/google/keywords_for_categories/live":
      return {
        keywords: items.map((it) => ({
          ...base, ...market,
          category_codes: ints(task?.category_codes),
          page_offset: int(task?.offset ?? 0),
          keyword: str(it.keyword),
          search_volume: int(it.keyword_info?.search_volume),
          cpc: float(it.keyword_info?.cpc),
          competition: float(it.keyword_info?.competition),
          competition_level: str(it.keyword_info?.competition_level),
          keyword_difficulty: int(it.keyword_properties?.keyword_difficulty),
          main_intent: str(it.search_intent_info?.main_intent),
          item: it,
        })),
      };

    case "/v3/dataforseo_labs/google/serp_competitors/live":
      return {
        competitors: items.map((it) => ({
          ...base, ...market,
          batch_keywords_count: Array.isArray(task?.keywords) ? task.keywords.length : null,
          domain: domainOf(it.domain) || null,
          keywords_count: int(it.keywords_count),
          avg_position: float(it.avg_position),
          median_position: float(it.median_position),
          rating: float(it.rating),
          etv: float(it.etv),
          visibility: float(it.visibility),
          item: it,
        })),
      };

    case "/v3/dataforseo_labs/google/bulk_traffic_estimation/live":
      return {
        domain_traffic: items.map((it) => ({
          ...base, ...market,
          target: domainOf(it.target) || null,
          organic_etv: float(it.metrics?.organic?.etv),
          organic_count: int(it.metrics?.organic?.count),
          item: it,
        })),
      };

    case "/v3/backlinks/bulk_ranks/live":
      return {
        domain_ranks: items.map((it) => ({ ...base, target: domainOf(it.target) || null, rank: int(it.rank), item: it })),
      };

    case "/v3/backlinks/summary/live":
      if (!result?.[0]) return {};
      return {
        backlink_summaries: [{
          ...base,
          target: str(task?.target),
          rank: int(r0.rank),
          backlinks: int(r0.backlinks),
          referring_domains: int(r0.referring_domains),
          referring_main_domains: int(r0.referring_main_domains),
          referring_ips: int(r0.referring_ips),
          referring_subnets: int(r0.referring_subnets),
          referring_pages: int(r0.referring_pages),
          backlinks_spam_score: int(r0.backlinks_spam_score),
          broken_backlinks: int(r0.broken_backlinks),
          crawled_pages: int(r0.crawled_pages),
          first_seen: str(r0.first_seen),
          item: r0,
        }],
      };

    case "/v3/backlinks/backlinks/live":
      return {
        backlinks: items.map((it) => ({
          ...base,
          target: str(task?.target),
          mode: str(task?.mode),
          url_from: str(it.url_from),
          domain_from: str(it.domain_from),
          url_to: str(it.url_to),
          domain_to: str(it.domain_to),
          anchor: str(it.anchor),
          text_pre: str(it.text_pre),
          text_post: str(it.text_post),
          item_type: str(it.item_type),
          dofollow: bool(it.dofollow),
          rank: int(it.rank),
          page_from_rank: int(it.page_from_rank),
          domain_from_rank: int(it.domain_from_rank),
          backlink_spam_score: int(it.backlink_spam_score),
          first_seen: str(it.first_seen),
          last_seen: str(it.last_seen),
          is_lost: bool(it.is_lost),
          is_new: bool(it.is_new),
          is_broken: bool(it.is_broken),
          item: it,
        })),
      };

    case "/v3/backlinks/referring_domains/live":
      return {
        referring_domains: items.map((it) => ({
          ...base,
          target: str(task?.target),
          domain: str(it.domain),
          rank: int(it.rank),
          backlinks: int(it.backlinks),
          referring_pages: int(it.referring_pages),
          backlinks_spam_score: int(it.backlinks_spam_score),
          broken_backlinks: int(it.broken_backlinks),
          first_seen: str(it.first_seen),
          lost_date: str(it.lost_date),
          item: it,
        })),
      };

    case "/v3/backlinks/domain_intersection/live": {
      const targetsMap: Record<string, string> = task?.targets ?? {};
      const targetSet = new Set(Object.values(targetsMap).map(domainOf));
      const rows: Row[] = [];
      for (const it of items) {
        const entries = Object.entries<any>(it.domain_intersection ?? {}).filter(([, e]) => e);
        // Le domaine référent est le champ qui ne correspond à aucune des cibles.
        let referring = "";
        for (const [, e] of entries) {
          const c = [e.domain, e.referring_domain, e.target].map(domainOf).find((d) => d && !targetSet.has(d));
          if (c) { referring = c; break; }
        }
        for (const [idx, e] of entries) {
          rows.push({
            ...base,
            targets: Object.values(targetsMap).map(String),
            exclude_targets: strs(task?.exclude_targets),
            intersection_mode: str(task?.intersection_mode),
            referring_domain: referring || null,
            target_index: int(Number(idx)),
            target: str(targetsMap[idx]),
            targets_linked: entries.length,
            rank: int(e.rank),
            backlinks: int(e.backlinks),
            backlinks_spam_score: int(e.backlinks_spam_score),
            first_seen: str(e.first_seen),
            item: e,
          });
        }
      }
      return { domain_intersections: rows };
    }

    default:
      return {};
  }
}

/** Nombre d'éléments renvoyés, pour la table api_calls. */
export function countItems(result: any[] | null): number {
  const r0 = result?.[0];
  if (r0 && Array.isArray(r0.items)) return r0.items.length;
  return result?.length ?? 0;
}
