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
