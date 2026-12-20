// Côté serveur : sauvegarde des projets de la console dans le bucket et historique des runs.
//
//   gs://<bucket>/projects/<run_id>.json.gz   état complet du projet (gzip), métadonnées = résumé
//   BigQuery api_calls                         un run_id par projet : tout ce qui a été lancé
//
// Un projet jamais sauvegardé (antérieur à la sauvegarde, ou navigateur effacé) peut être
// reconstitué à partir des tables BigQuery (rebuildFromBigQuery).
import "server-only";
import { bqQuery, downloadObject, gcpConfig, listObjects, uploadObjectWithMeta } from "./gcp";

export const PROJECT_PREFIX = "projects/";
export const projectObject = (id: string) => `${PROJECT_PREFIX}${id}.json.gz`;
export const isValidId = (id: string) => /^[a-zA-Z0-9_-]{1,80}$/.test(id);

export interface SavedProject {
  id: string;
  niche: string;
  locationCode: number | null;
  languageCode: string | null;
  keywords: number;
  domains: number;
  backlinks: number;
  opportunities: number;
  spent: number;
  createdAt: string | null;
  updatedAt: string;
  savedAt: string;
  size: number;
}

export interface RunSummary {
  id: string;
  niche: string | null;
  locationCode: number | null;
  languageCode: string | null;
  firstAt: string;
  lastAt: string;
  calls: number;
  cost: number;
  endpoints: string[];
}

/** Métadonnées d'objet (valeurs texte) <-> résumé du projet. */
export function metaToSaved(id: string, m: Record<string, string>, savedAt: string, size: number): SavedProject {
  const n = (v?: string) => (v ? Number(v) || 0 : 0);
  return {
    id,
    niche: m.niche || "",
    locationCode: m.location_code ? Number(m.location_code) : null,
    languageCode: m.language_code || null,
    keywords: n(m.keywords),
    domains: n(m.domains),
    backlinks: n(m.backlinks),
    opportunities: n(m.opportunities),
    spent: n(m.spent),
    createdAt: m.created_at || null,
    updatedAt: m.updated_at || savedAt,
    savedAt,
    size,
  };
}

export async function listSavedProjects(): Promise<SavedProject[]> {
  const objects = await listObjects(PROJECT_PREFIX);
  return objects
    .filter((o) => o.name.endsWith(".json.gz"))
    .map((o) => metaToSaved(o.name.slice(PROJECT_PREFIX.length, -".json.gz".length), o.metadata, o.updated, o.size))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveProject(id: string, gz: Buffer, meta: Record<string, string>) {
  return uploadObjectWithMeta(projectObject(id), gz, "application/gzip", meta);
}

export async function loadProject(id: string): Promise<Buffer | null> {
  return downloadObject(projectObject(id));
}

const T = (table: string) => `\`${gcpConfig.projectId}.${gcpConfig.dataset}.${table}\``;

/** Tous les runs (projets) connus de BigQuery, du plus récent au plus ancien. */
export async function listRuns(): Promise<RunSummary[]> {
  const rows = await bqQuery(`
    SELECT
      run_id AS id,
      ARRAY_AGG(niche IGNORE NULLS ORDER BY fetched_at DESC LIMIT 1)[SAFE_OFFSET(0)] AS niche,
      ARRAY_AGG(location_code IGNORE NULLS ORDER BY fetched_at DESC LIMIT 1)[SAFE_OFFSET(0)] AS location_code,
      ARRAY_AGG(language_code IGNORE NULLS ORDER BY fetched_at DESC LIMIT 1)[SAFE_OFFSET(0)] AS language_code,
      MIN(fetched_at) AS first_at,
      MAX(fetched_at) AS last_at,
      COUNT(*) AS calls,
      ROUND(SUM(cost), 4) AS cost,
      ARRAY_AGG(DISTINCT endpoint IGNORE NULLS) AS endpoints
    FROM ${T("api_calls")}
    WHERE run_id IS NOT NULL
    GROUP BY run_id
    ORDER BY last_at DESC
    LIMIT 1000`);
  return rows.map((r) => ({
    id: r.id,
    niche: r.niche,
    locationCode: r.location_code,
    languageCode: r.language_code,
    firstAt: r.first_at,
    lastAt: r.last_at,
    calls: r.calls,
    cost: r.cost ?? 0,
    endpoints: r.endpoints ?? [],
  }));
}

// ---------------------------------------------------------------------------
// Reconstitution d'un projet à partir de BigQuery

interface Call {
  request_id: string; endpoint: string; fetched_at: string; task: any; cost: number;
  location_code: number | null; language_code: string | null; niche: string | null;
  status_code: number | null; raw_uri: string | null;
}

const EP = {
  keywords: "/v3/dataforseo_labs/google/keywords_for_categories/live",
  competitors: "/v3/dataforseo_labs/google/serp_competitors/live",
  ranks: "/v3/backlinks/bulk_ranks/live",
  traffic: "/v3/dataforseo_labs/google/bulk_traffic_estimation/live",
  summary: "/v3/backlinks/summary/live",
  backlinks: "/v3/backlinks/backlinks/live",
  referring: "/v3/backlinks/referring_domains/live",
  intersection: "/v3/backlinks/domain_intersection/live",
};

/**
 * Dernière « série » d'appels d'un endpoint : les étapes 1 et 2 remplacent leurs résultats à chaque
 * lancement, on ne garde donc que les appels consécutifs (écart < 20 min) du dernier lancement.
 */
function lastSeries(calls: Call[], endpoint: string, gapMs = 20 * 60_000): Call[] {
  const list = calls.filter((c) => c.endpoint === endpoint).sort((a, b) => b.fetched_at.localeCompare(a.fetched_at));
  const out: Call[] = [];
  for (const c of list) {
    const prev = out[out.length - 1];
    if (prev && Date.parse(prev.fetched_at) - Date.parse(c.fetched_at) > gapMs) break;
    out.push(c);
  }
  return out;
}

const domainOf = (s: unknown) =>
  typeof s === "string" ? s.toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/^www\./, "").replace(/:\d+$/, "") : "";

const BACKLINK_FIELDS = [
  "url_from", "domain_from", "url_to", "anchor", "text_pre", "text_post", "dofollow", "rank",
  "domain_from_rank", "backlink_spam_score", "first_seen", "last_seen", "is_lost",
];
const REFERRING_FIELDS = ["domain", "rank", "backlinks", "referring_pages", "backlinks_spam_score", "first_seen", "lost_date"];
const pick = (o: any, fields: string[]) => Object.fromEntries(fields.map((f) => [f, o?.[f] ?? null]));

/** Reconstitue l'état de la console (même forme que State côté navigateur) pour un run_id. */
export async function rebuildFromBigQuery(runId: string): Promise<Record<string, any> | null> {
  const p = { run: runId };
  const calls = (await bqQuery(
    `SELECT request_id, endpoint, fetched_at, task, cost, location_code, language_code, niche, status_code, raw_uri
     FROM ${T("api_calls")} WHERE run_id = @run ORDER BY fetched_at`,
    p,
  )) as Call[];
  if (!calls.length) return null;

  const ok = calls.filter((c) => c.status_code == null || c.status_code === 20000);
  const kwCalls = lastSeries(ok, EP.keywords);
  const compCalls = lastSeries(ok, EP.competitors);
  const interCalls = ok.filter((c) => c.endpoint === EP.intersection);
  const interCall = interCalls[interCalls.length - 1];
  // Couples cible <- source : dernier appel par domaine exclu (la cible).
  const pairCalls = new Map<string, Call>();
  for (const c of interCalls) {
    const ex = c.task?.exclude_targets;
    if (Array.isArray(ex) && ex.length === 1 && ex[0]) pairCalls.set(domainOf(ex[0]), c);
  }
  const ids = (cs: (Call | undefined)[]) => new Set(cs.filter(Boolean).map((c) => c!.request_id));
  const kwIds = ids(kwCalls);
  const compIds = ids(compCalls);
  const interIds = ids([interCall]);
  const pairIds = new Map([...pairCalls].map(([t, c]) => [c.request_id, t]));

  const [kwRows, compRows, rankRows, trafficRows, sumRows, blRows, refRows, interRows] = await Promise.all([
    kwCalls.length
      ? bqQuery(`SELECT request_id, category_codes, keyword, search_volume, cpc, competition, keyword_difficulty, main_intent
                 FROM ${T("keywords")} WHERE run_id = @run`, p)
      : [],
    compCalls.length
      ? bqQuery(`SELECT request_id, domain, keywords_count, avg_position, etv, visibility FROM ${T("competitors")} WHERE run_id = @run`, p)
      : [],
    bqQuery(`SELECT target, rank, fetched_at FROM ${T("domain_ranks")} WHERE run_id = @run ORDER BY fetched_at`, p),
    bqQuery(`SELECT target, organic_etv, organic_count, fetched_at FROM ${T("domain_traffic")} WHERE run_id = @run ORDER BY fetched_at`, p),
    bqQuery(`SELECT request_id, target, item, fetched_at FROM ${T("backlink_summaries")} WHERE run_id = @run ORDER BY fetched_at`, p),
    bqQuery(`SELECT request_id, target, ${BACKLINK_FIELDS.join(", ")}, fetched_at FROM ${T("backlinks")} WHERE run_id = @run ORDER BY fetched_at`, p),
    bqQuery(`SELECT request_id, target, ${REFERRING_FIELDS.join(", ")}, fetched_at FROM ${T("referring_domains")} WHERE run_id = @run ORDER BY fetched_at`, p),
    interCalls.length
      ? bqQuery(`SELECT request_id, referring_domain, target, rank, backlinks, backlinks_spam_score FROM ${T("domain_intersections")} WHERE run_id = @run`, p)
      : [],
  ]);

  // Marché et niche : valeurs les plus récentes.
  const last = <K extends keyof Call>(k: K) => [...calls].reverse().find((c) => c[k] != null)?.[k] ?? null;
  const locationCode = (last("location_code") as number | null) ?? 2250;
  const languageCode = (last("language_code") as string | null) ?? "fr";
  const niche = (last("niche") as string | null) ?? "";

  // Étape 0 : catégories utilisées pour les mots-clés
  const codes = [...new Set(kwCalls.flatMap((c) => (Array.isArray(c.task?.category_codes) ? c.task.category_codes : [])).map(Number))]
    .filter((n) => Number.isFinite(n));
  let names = new Map<number, string>();
  if (codes.length) {
    const rows = await bqQuery(
      `SELECT category_code, ANY_VALUE(category_name) AS name FROM ${T("google_categories")}
       WHERE category_code IN UNNEST([${codes.map((c) => Math.trunc(c)).join(",")}]) GROUP BY category_code`,
    ).catch(() => []);
    names = new Map(rows.map((r) => [r.category_code, r.name]));
  }
  const categories = codes.map((code) => ({ code, name: names.get(code) }));

  // Étape 1 : mots-clés du dernier lancement
  const keywords = new Map<string, any>();
  for (const r of kwRows) {
    if (!kwIds.has(r.request_id)) continue;
    const kw = String(r.keyword ?? "").trim();
    if (!kw || keywords.has(kw)) continue;
    const cc: number[] = r.category_codes ?? [];
    keywords.set(kw, {
      keyword: kw,
      volume: r.search_volume,
      cpc: r.cpc,
      competition: r.competition,
      difficulty: r.keyword_difficulty,
      intent: r.main_intent,
      category: cc.length === 1 ? cc[0] : null,
    });
  }

  // Étape 2 : domaines concurrents (agrégés sur les lots du dernier lancement)
  const acc = new Map<string, any>();
  for (const r of compRows) {
    if (!compIds.has(r.request_id)) continue;
    const domain = domainOf(r.domain);
    if (!domain) continue;
    const n = Number(r.keywords_count ?? 0);
    const cur = acc.get(domain) ?? { domain, keywordsCount: 0, posSum: 0, posWeight: 0, etv: 0, visibility: 0 };
    cur.keywordsCount += n;
    cur.etv += Number(r.etv ?? 0);
    cur.visibility += Number(r.visibility ?? 0);
    if (typeof r.avg_position === "number" && n > 0) { cur.posSum += r.avg_position * n; cur.posWeight += n; }
    acc.set(domain, cur);
  }
  const ranks = new Map<string, number | null>();
  for (const r of rankRows) if (r.target) ranks.set(domainOf(r.target), r.rank);
  const traffic = new Map<string, { etv: number | null; count: number | null }>();
  for (const r of trafficRows) if (r.target) traffic.set(domainOf(r.target), { etv: r.organic_etv, count: r.organic_count });

  const competitors = [...acc.values()]
    .map(({ posSum, posWeight, ...c }) => ({
      ...c,
      avgPosition: posWeight ? posSum / posWeight : null,
      rank: ranks.get(c.domain) ?? null,
      totalEtv: traffic.get(c.domain)?.etv ?? undefined,
      totalKeywords: traffic.get(c.domain)?.count ?? undefined,
    }))
    .sort((a, b) => b.keywordsCount - a.keywordsCount);

  // Étape 4 : backlinks (dernière collecte de chaque domaine)
  const backlinks: Record<string, any> = {};
  const touch = (t: string, at: string) => {
    backlinks[t] ??= {};
    if (!backlinks[t].updatedAt || at > backlinks[t].updatedAt) backlinks[t].updatedAt = at;
    return backlinks[t];
  };
  for (const r of sumRows) if (r.target) touch(r.target, r.fetched_at).summary = r.item ?? null;
  const lastRequest = (rows: any[]) => {
    const m = new Map<string, string>();
    for (const r of rows) if (r.target) m.set(r.target, r.request_id); // trié par fetched_at
    return m;
  };
  const blLast = lastRequest(blRows);
  for (const r of blRows) {
    if (!r.target || blLast.get(r.target) !== r.request_id) continue;
    const b = touch(r.target, r.fetched_at);
    (b.backlinks ??= []).push(pick(r, BACKLINK_FIELDS));
  }
  const refLast = lastRequest(refRows);
  for (const r of refRows) {
    if (!r.target || refLast.get(r.target) !== r.request_id) continue;
    const b = touch(r.target, r.fetched_at);
    (b.referring ??= []).push(pick(r, REFERRING_FIELDS));
  }
  const blTargets = [...new Set(
    calls.filter((c) => [EP.summary, EP.backlinks, EP.referring].includes(c.endpoint) && c.task?.target).map((c) => String(c.task.target)),
  )];

  // Étape 5 : opportunités (dernière intersection)
  const interTargets: string[] = interCall ? Object.values<string>(interCall.task?.targets ?? {}).map(String) : [];
  const opp = new Map<string, any>();
  for (const r of interRows) {
    if (!interIds.has(r.request_id) || !r.referring_domain) continue;
    const o = opp.get(r.referring_domain) ?? { domain: r.referring_domain, linkedTargets: [], targetsCount: 0, backlinks: 0, rank: null, spamScore: null };
    if (r.target && !o.linkedTargets.includes(r.target)) o.linkedTargets.push(r.target);
    o.targetsCount = o.linkedTargets.length;
    o.backlinks += Number(r.backlinks ?? 0);
    if (typeof r.rank === "number") o.rank = Math.max(o.rank ?? 0, r.rank);
    if (typeof r.backlinks_spam_score === "number") o.spamScore = Math.max(o.spamScore ?? 0, r.backlinks_spam_score);
    const t = traffic.get(r.referring_domain);
    if (t) { o.totalEtv = t.etv; o.totalKeywords = t.count; }
    opp.set(r.referring_domain, o);
  }
  const opportunities = [...opp.values()].sort((a, b) => b.targetsCount - a.targetsCount || (b.rank ?? 0) - (a.rank ?? 0));
  const pairAcc = new Map<string, any>();
  for (const r of interRows) {
    const target = pairIds.get(r.request_id);
    if (!target || !r.referring_domain) continue;
    const key = `${target}|${r.referring_domain}`;
    const p = pairAcc.get(key) ?? { target, source: r.referring_domain, peers: [], peersCount: 0, backlinks: 0, rank: null, spamScore: null, method: "A" };
    if (r.target && !p.peers.includes(r.target)) p.peers.push(r.target);
    p.peersCount = p.peers.length;
    p.backlinks += Number(r.backlinks ?? 0);
    if (typeof r.rank === "number") p.rank = Math.max(p.rank ?? 0, r.rank);
    if (typeof r.backlinks_spam_score === "number") p.spamScore = Math.max(p.spamScore ?? 0, r.backlinks_spam_score);
    const t = traffic.get(r.referring_domain);
    if (t) { p.totalEtv = t.etv; p.totalKeywords = t.count; }
    pairAcc.set(key, p);
  }
  const pairs = [...pairAcc.values()];
  const pairRuns: Record<string, any> = {};
  for (const [target, c] of pairCalls) {
    pairRuns[target] = {
      at: c.fetched_at, method: "A",
      peers: Object.values<string>(c.task?.targets ?? {}).map(String),
      count: pairs.filter((p) => p.target === target).length,
    };
  }
  const myDomain = Array.isArray(interCall?.task?.exclude_targets) ? String(interCall!.task.exclude_targets[0] ?? "") : "";

  // Journal
  const short = (c: Call) => {
    const t = c.task ?? {};
    if (t.target) return String(t.target);
    if (Array.isArray(t.category_codes)) return `catégories ${t.category_codes.join(",")}`;
    if (Array.isArray(t.keywords)) return `${t.keywords.length} mots-clés`;
    if (Array.isArray(t.targets)) return `${t.targets.length} cibles`;
    if (t.targets && typeof t.targets === "object") return `${Object.keys(t.targets).length} concurrents`;
    return "";
  };
  const log = [...calls].reverse().slice(0, 300).map((c) => ({
    at: c.fetched_at,
    endpoint: c.endpoint,
    cost: c.cost ?? 0,
    info: `(reconstitué depuis BigQuery) ${short(c)}`.trim(),
    error: c.status_code != null && c.status_code !== 20000,
    archive: { status: "ok", rawUri: c.raw_uri ?? undefined },
  }));

  return {
    runId,
    createdAt: calls[0].fetched_at,
    niche,
    locationCode,
    languageCode,
    categories,
    keywords: [...keywords.values()].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)),
    kwRemoved: [],
    competitors,
    selectedDomains: blTargets,
    backlinks,
    myDomain,
    opportunities,
    opportunityTargets: interTargets,
    pairs,
    pairRuns,
    spent: calls.reduce((s, c) => s + (c.cost ?? 0), 0),
    log,
    restoredFrom: "bigquery",
  };
}
