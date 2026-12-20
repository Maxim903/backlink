import "server-only";
import { gzipSync, gunzipSync } from "node:zlib";
import { downloadWithGeneration, GenerationConflict, uploadIfGeneration } from "./gcp";
import { emptyInbox, type Inbox } from "./inbox";

export const INBOX_OBJECT = "crm/inbox.json.gz";
const MAX_REQUESTS = 5000;

export async function readInbox(): Promise<Inbox> {
  const r = await downloadWithGeneration(INBOX_OBJECT);
  return r ? (JSON.parse(gunzipSync(r.body).toString("utf8")) as Inbox) : emptyInbox();
}

/**
 * Lecture-modification-écriture protégée : si le document a changé entre-temps
 * (autre demande, webhook Stripe, console), on relit et on rejoue la modification.
 */
export async function updateInbox<R>(fn: (inbox: Inbox) => R): Promise<R> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await downloadWithGeneration(INBOX_OBJECT);
    const inbox = r ? (JSON.parse(gunzipSync(r.body).toString("utf8")) as Inbox) : emptyInbox();
    const result = fn(inbox);
    inbox.requests = inbox.requests.slice(-MAX_REQUESTS);
    inbox.updatedAt = new Date().toISOString();
    try {
      await uploadIfGeneration(INBOX_OBJECT, gzipSync(JSON.stringify(inbox)), "application/gzip", r?.generation ?? "0");
      return result;
    } catch (e) {
      if (!(e instanceof GenerationConflict)) throw e;
      await new Promise((ok) => setTimeout(ok, 150 + Math.random() * 350));
    }
  }
  throw new Error("Demandes du site : trop de modifications simultanées, réessayez.");
}
