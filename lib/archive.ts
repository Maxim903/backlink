// Archivage d'un appel DataForSEO :
//   1. JSON brut (requête + réponse complète)  -> gs://<bucket>/raw/<endpoint>/dt=<jour>/<run>/<request>.json
//   2. Lignes aplaties (NDJSON) par table      -> gs://<bucket>/flat/<table>/dt=<jour>/<run>/<request>.ndjson
//   3. Chargement de ces lignes dans BigQuery  -> <projet>.<dataset>.<table> (+ api_calls)
import "server-only";
import { randomUUID } from "node:crypto";
import { archiveEnabled, gcpConfig, loadNdjson, uploadObject, waitForJobs, type LoadJob } from "./gcp";
import { countItems, flatten, type Base } from "./flatten";

export interface ArchiveMeta { runId?: string; niche?: string }

export interface ArchiveReport {
  status: "ok" | "partial" | "error" | "disabled";
  rawUri?: string;
  tables?: { table: string; rows: number; state: string; error?: string }[];
  error?: string;
}

// Appels de service (solde du compte) : rien à archiver.
const SKIP_ENDPOINTS = new Set(["/v3/appendix/user_data"]);

export async function archiveCall(
  endpoint: string,
  task: unknown,
  rawResponse: any,
  meta: ArchiveMeta,
): Promise<ArchiveReport> {
  if (!archiveEnabled()) return { status: "disabled" };
  if (SKIP_ENDPOINTS.has(endpoint)) return { status: "disabled" };

  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const requestId = randomUUID();
  const run = (meta.runId || "sans-projet").replace(/[^a-zA-Z0-9_-]/g, "");
  const slug = endpoint.replace(/^\/v3\//, "").replace(/\/live$/, "").replace(/\//g, "__");
  const t = rawResponse?.tasks?.[0] ?? {};
  const result: any[] | null = t.result ?? null;

  try {
    const base: Base = {
      request_id: requestId,
      run_id: meta.runId ?? null,
      niche: meta.niche ?? null,
      fetched_at: now.toISOString(),
    };

    // 1. JSON brut
    const rawUri = await uploadObject(
      `raw/${slug}/dt=${day}/${run}/${requestId}.json`,
      JSON.stringify({
        request_id: requestId,
        fetched_at: base.fetched_at,
        run_id: base.run_id,
        niche: base.niche,
        endpoint,
        task,
        response: rawResponse,
      }),
      "application/json",
    );

    // 2 + 3. Tables aplaties
    const tables = flatten(endpoint, task, result, base);
    tables.api_calls = [{
      ...base,
      endpoint,
      location_code: (task as any)?.location_code ?? null,
      language_code: (task as any)?.language_code ?? null,
      task: task ?? null,
      cost: Number(rawResponse?.cost ?? t.cost ?? 0),
      status_code: t.status_code ?? null,
      status_message: t.status_message ?? null,
      result_count: result?.length ?? 0,
      items_count: countItems(result),
      raw_uri: rawUri,
    }];

    const jobs: LoadJob[] = [];
    await Promise.all(
      Object.entries(tables)
        .filter(([, rows]) => rows.length)
        .map(async ([table, rows]) => {
          const ndjson = rows.map((r) => JSON.stringify(r)).join("\n");
          await uploadObject(`flat/${table}/dt=${day}/${run}/${requestId}.ndjson`, ndjson, "application/x-ndjson");
          jobs.push(await loadNdjson(table, ndjson, rows.length));
        }),
    );
    await waitForJobs(jobs);

    const failed = jobs.filter((j) => j.error);
    return {
      status: failed.length ? (failed.length === jobs.length ? "error" : "partial") : "ok",
      rawUri,
      tables: jobs.map(({ table, rows, state, error }) => ({ table, rows, state, error })),
      error: failed.length ? failed.map((j) => `${j.table} : ${j.error}`).join(" ; ") : undefined,
    };
  } catch (e) {
    // L'archivage ne doit jamais bloquer la console : on renvoie l'erreur sans échouer l'appel.
    console.error("[archive]", endpoint, e);
    return { status: "error", error: (e as Error).message };
  }
}

export function archiveTarget() {
  const { projectId, bucket, dataset, location } = gcpConfig;
  return { enabled: archiveEnabled(), projectId, bucket, dataset, location };
}
