// Côté serveur : accès à Google Cloud (Storage + BigQuery) par l'API REST,
// avec un compte de service (clé JSON dans GCP_SERVICE_ACCOUNT_KEY).
import "server-only";
import { createSign } from "node:crypto";

interface ServiceAccount { client_email: string; private_key: string; project_id?: string }

export const gcpConfig = {
  projectId: process.env.GCP_PROJECT_ID || "test-barometre-juridique",
  bucket: process.env.GCS_BUCKET || "baklink",
  dataset: process.env.BQ_DATASET || "backlinks",
  location: process.env.BQ_LOCATION || "europe-west9",
};

/** L'archivage est actif dès que la clé du compte de service est fournie (ARCHIVE_ENABLED=false pour le couper). */
export function archiveEnabled() {
  return Boolean(process.env.GCP_SERVICE_ACCOUNT_KEY) && process.env.ARCHIVE_ENABLED !== "false";
}

function serviceAccount(): ServiceAccount {
  const raw = process.env.GCP_SERVICE_ACCOUNT_KEY!.trim();
  // Accepte le JSON tel quel ou encodé en base64.
  const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  const sa = JSON.parse(json) as ServiceAccount;
  sa.private_key = sa.private_key.replace(/\\n/g, "\n");
  return sa;
}

let cached: { token: string; exp: number } | null = null;

async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const sa = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/devstorage.read_write https://www.googleapis.com/auth/bigquery",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key, "base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Authentification Google : ${json.error_description ?? json.error ?? res.status}`);
  cached = { token: json.access_token, exp: Date.now() + json.expires_in * 1000 };
  return cached.token;
}

async function gfetch(url: string, init: RequestInit): Promise<any> {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, ...(init.headers ?? {}) },
    cache: "no-store",
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(json.error?.message ?? `HTTP ${res.status} sur ${new URL(url).pathname}`);
  return json;
}

/** Dépose un objet dans le bucket ; renvoie son URI gs://. */
export async function uploadObject(name: string, body: string, contentType: string): Promise<string> {
  const { bucket } = gcpConfig;
  await gfetch(
    `https://storage.googleapis.com/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(name)}`,
    { method: "POST", headers: { "Content-Type": contentType }, body },
  );
  return `gs://${bucket}/${name}`;
}

export interface LoadJob { table: string; jobId: string; state: string; error?: string; rows: number }

/**
 * Charge des lignes NDJSON dans une table existante (WRITE_APPEND) par un job de chargement.
 * Les données sont envoyées directement à BigQuery (pas de dépendance à la région du bucket).
 */
export async function loadNdjson(table: string, ndjson: string, rows: number): Promise<LoadJob> {
  const { projectId, dataset, location } = gcpConfig;
  const boundary = `dfs${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const config = {
    configuration: {
      load: {
        destinationTable: { projectId, datasetId: dataset, tableId: table },
        sourceFormat: "NEWLINE_DELIMITED_JSON",
        writeDisposition: "WRITE_APPEND",
        createDisposition: "CREATE_NEVER",
        ignoreUnknownValues: true,
      },
      labels: { source: "backlink-console" },
    },
    jobReference: { projectId, location },
  };
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(config)}\r\n` +
    `--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n${ndjson}\r\n--${boundary}--`;
  const job = await gfetch(
    `https://bigquery.googleapis.com/upload/bigquery/v2/projects/${projectId}/jobs?uploadType=multipart`,
    { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body },
  );
  return {
    table,
    rows,
    jobId: job.jobReference.jobId,
    state: job.status?.state ?? "PENDING",
    error: job.status?.errorResult?.message,
  };
}

/** Attend la fin des jobs (dans la limite de `timeoutMs`) et renvoie leur état. */
export async function waitForJobs(jobs: LoadJob[], timeoutMs = 10_000): Promise<LoadJob[]> {
  const { projectId, location } = gcpConfig;
  const deadline = Date.now() + timeoutMs;
  let pending = jobs.filter((j) => j.state !== "DONE");
  while (pending.length && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1000));
    await Promise.all(
      pending.map(async (j) => {
        const r = await gfetch(
          `https://bigquery.googleapis.com/bigquery/v2/projects/${projectId}/jobs/${j.jobId}?location=${location}`,
          { method: "GET" },
        );
        j.state = r.status?.state ?? j.state;
        j.error = r.status?.errorResult?.message ?? (r.status?.errors?.[0]?.message || undefined);
      }),
    );
    pending = jobs.filter((j) => j.state !== "DONE");
  }
  return jobs;
}

// ---------------------------------------------------------------------------
// Sauvegarde des projets de la console (lecture / écriture d'objets, requêtes)

/** Dépose un objet avec des métadonnées personnalisées (upload multipart). */
export async function uploadObjectWithMeta(
  name: string,
  body: Buffer,
  contentType: string,
  metadata: Record<string, string>,
): Promise<string> {
  const { bucket } = gcpConfig;
  const boundary = `obj${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const head = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      JSON.stringify({ name, contentType, metadata }) +
      `\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--`);
  await gfetch(`https://storage.googleapis.com/upload/storage/v1/b/${bucket}/o?uploadType=multipart`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body: Buffer.concat([head, body, tail]),
  });
  return `gs://${bucket}/${name}`;
}

export interface StoredObject { name: string; size: number; updated: string; metadata: Record<string, string> }

/** Liste les objets d'un préfixe (toutes les pages). */
export async function listObjects(prefix: string): Promise<StoredObject[]> {
  const { bucket } = gcpConfig;
  const out: StoredObject[] = [];
  let pageToken = "";
  do {
    const q = new URLSearchParams({ prefix, fields: "items(name,size,updated,metadata),nextPageToken", maxResults: "1000" });
    if (pageToken) q.set("pageToken", pageToken);
    const r = await gfetch(`https://storage.googleapis.com/storage/v1/b/${bucket}/o?${q}`, { method: "GET" });
    for (const it of r.items ?? []) {
      out.push({ name: it.name, size: Number(it.size ?? 0), updated: it.updated, metadata: it.metadata ?? {} });
    }
    pageToken = r.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

/** Lit le contenu brut d'un objet (null s'il n'existe pas). */
export async function downloadObject(name: string): Promise<Buffer | null> {
  const { bucket } = gcpConfig;
  const res = await fetch(
    `https://storage.googleapis.com/storage/v1/b/${bucket}/o/${encodeURIComponent(name)}?alt=media`,
    { headers: { Authorization: `Bearer ${await accessToken()}`, "Accept-Encoding": "identity" }, cache: "no-store" },
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error?.message ?? `HTTP ${res.status} en lecture de ${name}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

/** Requête BigQuery (SQL standard, paramètres nommés STRING) ; renvoie les lignes en objets. */
export async function bqQuery(sql: string, params: Record<string, string> = {}): Promise<Record<string, any>[]> {
  const { projectId, location } = gcpConfig;
  let r = await gfetch(`https://bigquery.googleapis.com/bigquery/v2/projects/${projectId}/queries`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: sql,
      useLegacySql: false,
      location,
      timeoutMs: 30_000,
      maxResults: 100_000,
      parameterMode: "NAMED",
      queryParameters: Object.entries(params).map(([name, value]) => ({
        name, parameterType: { type: "STRING" }, parameterValue: { value },
      })),
      labels: { source: "backlink-console" },
    }),
  });
  const jobId = r.jobReference?.jobId;
  const deadline = Date.now() + 50_000;
  while (!r.jobComplete && Date.now() < deadline) {
    r = await gfetch(
      `https://bigquery.googleapis.com/bigquery/v2/projects/${projectId}/queries/${jobId}?location=${location}&timeoutMs=10000&maxResults=100000`,
      { method: "GET" },
    );
  }
  if (!r.jobComplete) throw new Error("Requête BigQuery trop longue.");
  const fields: any[] = r.schema?.fields ?? [];
  const rows: Record<string, any>[] = (r.rows ?? []).map((row: any) => decodeRow(fields, row));
  // Pages suivantes
  let pageToken: string | undefined = r.pageToken;
  while (pageToken) {
    const p = await gfetch(
      `https://bigquery.googleapis.com/bigquery/v2/projects/${projectId}/queries/${jobId}?location=${location}&pageToken=${encodeURIComponent(pageToken)}&maxResults=100000`,
      { method: "GET" },
    );
    for (const row of p.rows ?? []) rows.push(decodeRow(fields, row));
    pageToken = p.pageToken;
  }
  return rows;
}

function decodeValue(field: any, v: any): any {
  if (v === null || v === undefined) return null;
  if (field.mode === "REPEATED") return (v as any[]).map((x) => decodeValue({ ...field, mode: "NULLABLE" }, x.v));
  switch (field.type) {
    case "INTEGER": case "INT64": case "FLOAT": case "FLOAT64": case "NUMERIC": return Number(v);
    case "BOOLEAN": case "BOOL": return v === "true";
    case "TIMESTAMP": return new Date(Number(v) * 1000).toISOString();
    case "JSON": try { return JSON.parse(v); } catch { return v; }
    case "RECORD": case "STRUCT": return decodeRow(field.fields ?? [], v);
    default: return v;
  }
}

function decodeRow(fields: any[], row: any): Record<string, any> {
  const o: Record<string, any> = {};
  fields.forEach((f, i) => { o[f.name] = decodeValue(f, row.f[i]?.v); });
  return o;
}

/** Lit un objet avec son numéro de génération (null s'il n'existe pas). */
export async function downloadWithGeneration(name: string): Promise<{ body: Buffer; generation: string } | null> {
  const { bucket } = gcpConfig;
  const res = await fetch(
    `https://storage.googleapis.com/storage/v1/b/${bucket}/o/${encodeURIComponent(name)}?alt=media`,
    { headers: { Authorization: `Bearer ${await accessToken()}`, "Accept-Encoding": "identity" }, cache: "no-store" },
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error?.message ?? `HTTP ${res.status} en lecture de ${name}`);
  }
  return { body: Buffer.from(await res.arrayBuffer()), generation: res.headers.get("x-goog-generation") ?? "0" };
}

export class GenerationConflict extends Error {}

/**
 * Remplace un objet seulement s'il est encore à la génération attendue ("0" = ne doit pas exister) :
 * évite d'écraser une version enregistrée entre-temps depuis un autre onglet.
 */
export async function uploadIfGeneration(name: string, body: Buffer, contentType: string, generation: string): Promise<string> {
  const { bucket } = gcpConfig;
  const q = new URLSearchParams({ uploadType: "media", name, ifGenerationMatch: generation });
  const res = await fetch(`https://storage.googleapis.com/upload/storage/v1/b/${bucket}/o?${q}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": contentType },
    body: new Uint8Array(body),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 412) throw new GenerationConflict("Le CRM a été modifié ailleurs entre-temps.");
  if (!res.ok) throw new Error(json.error?.message ?? `HTTP ${res.status} en écriture de ${name}`);
  return String(json.generation);
}
