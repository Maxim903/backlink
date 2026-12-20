// Côté serveur uniquement : appel à l'API DataForSEO avec les identifiants d'environnement.
import "server-only";

const API_BASE = "https://api.dataforseo.com";

// Seuls les endpoints de la chaîne (options A) sont autorisés par la console.
export const ALLOWED_ENDPOINTS: Record<string, "GET" | "POST"> = {
  // Étape 0 – catégories
  "/v3/dataforseo_labs/categories": "GET",
  "/v3/dataforseo_labs/google/categories_for_domain/live": "POST",
  // Étape 1 – mots-clés (option A)
  "/v3/dataforseo_labs/google/keywords_for_categories/live": "POST",
  // Étape 2 – domaines (option A)
  "/v3/dataforseo_labs/google/serp_competitors/live": "POST",
  // Étape 3 – force des domaines et trafic total (pertinence netlinking)
  "/v3/backlinks/bulk_ranks/live": "POST",
  "/v3/dataforseo_labs/google/bulk_traffic_estimation/live": "POST",
  // Étape 4 – backlinks
  "/v3/backlinks/summary/live": "POST",
  "/v3/backlinks/backlinks/live": "POST",
  "/v3/backlinks/referring_domains/live": "POST",
  // Étape 5 – opportunités
  "/v3/backlinks/domain_intersection/live": "POST",
  // Étape 6 – enrichissement des prospects (WHOIS, pages contact / mentions légales)
  "/v3/domain_analytics/whois/overview/live": "POST",
  "/v3/on_page/content_parsing/live": "POST",
  // Pilotage – solde du compte
  "/v3/appendix/user_data": "GET",
};

export class DfsError extends Error {
  constructor(message: string, public status = 502, public code?: number) {
    super(message);
  }
}

export function hasCredentials() {
  return Boolean(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD);
}

export interface DfsTaskResult {
  cost: number;
  result: unknown[] | null;
  statusCode: number;
  statusMessage: string;
  /** Réponse complète de DataForSEO, pour l'archivage. */
  raw: any;
}

export async function callDataForSeo(endpoint: string, task?: unknown): Promise<DfsTaskResult> {
  const method = ALLOWED_ENDPOINTS[endpoint];
  if (!method) throw new DfsError(`Endpoint non autorisé : ${endpoint}`, 400);
  if (!hasCredentials()) {
    throw new DfsError("DATAFORSEO_LOGIN / DATAFORSEO_PASSWORD ne sont pas configurés.", 500);
  }

  const auth = Buffer.from(
    `${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`,
  ).toString("base64");

  const res = await fetch(API_BASE + endpoint, {
    method,
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    // Une seule tâche par appel, dans un tableau JSON.
    body: method === "POST" ? JSON.stringify([task ?? {}]) : undefined,
    cache: "no-store",
  });

  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new DfsError(`Réponse DataForSEO illisible (HTTP ${res.status}) : ${text.slice(0, 200)}`);
  }

  if (!res.ok || json.status_code !== 20000) {
    throw new DfsError(
      `DataForSEO ${json.status_code ?? res.status} : ${json.status_message ?? res.statusText}`,
      res.status >= 400 ? res.status : 502,
      json.status_code,
    );
  }

  const t = json.tasks?.[0];
  if (!t) throw new DfsError("Réponse DataForSEO sans tâche.");
  if (t.status_code !== 20000) {
    throw new DfsError(`DataForSEO ${t.status_code} : ${t.status_message}`, 502, t.status_code);
  }

  return {
    cost: Number(json.cost ?? t.cost ?? 0),
    result: t.result ?? null,
    statusCode: t.status_code,
    statusMessage: t.status_message,
    raw: json,
  };
}
