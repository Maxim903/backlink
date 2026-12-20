import "server-only";
import type { AiEffort, AiProvider, AiUsage } from "./models";

// Appels aux API Gemini (Google AI Studio) et DeepSeek, en HTTP direct (pas de SDK).
// Chaque appel renvoie le texte JSON produit par le modèle et la consommation de tokens.

export class AiError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

export interface AiCall {
  model: string;
  system: string;
  user: string;
  schema: Record<string, unknown>;
  effort: AiEffort;
}
export interface AiReply { text: string; usage: AiUsage; model: string }

const GEMINI = () => (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com").replace(/\/$/, "");
const DEEPSEEK = () => (process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/$/, "");

export const providerKey = (p: AiProvider) => (p === "gemini" ? process.env.GEMINI_API_KEY : process.env.DEEPSEEK_API_KEY)?.trim() || "";

async function post(url: string, headers: Record<string, string>, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(280_000) });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* réponse non JSON */ }
  return { status: res.status, json, text };
}

function apiError(provider: string, status: number, json: any, text: string) {
  const msg = json?.error?.message ?? json?.message ?? text.slice(0, 300);
  if (status === 401 || status === 403) return new AiError(`${provider} : clé API refusée (${msg}).`, 502);
  if (status === 402) return new AiError(`${provider} : solde insuffisant sur le compte API.`, 502);
  if (status === 404) return new AiError(`${provider} : modèle introuvable (${msg}). Listez les modèles disponibles dans les réglages.`, 400);
  if (status === 429) return new AiError(`${provider} : limite de débit ou quota atteint, réessayez plus tard (${msg}).`, 429);
  return new AiError(`${provider} ${status} : ${msg}`, 502);
}

/**
 * Essaie les variantes de requête dans l'ordre : si l'API rejette un paramètre (400),
 * on passe à une variante plus simple (sans schéma, sans réglage de réflexion).
 */
async function tryVariants(provider: string, variants: (() => Promise<{ status: number; json: any; text: string }>)[]) {
  let last: { status: number; json: any; text: string } | null = null;
  for (const v of variants) {
    last = await v();
    if (last.status !== 400 && last.status !== 422) break;
  }
  if (!last || last.status >= 300) throw apiError(provider, last?.status ?? 0, last?.json, last?.text ?? "");
  return last.json;
}

// ---------------------------------------------------------------------------
// Gemini : generateContent, sortie JSON contrainte par schéma.

function geminiThinking(id: string, effort: AiEffort) {
  if (/^gemini-[3-9]/.test(id)) return { thinkingLevel: effort };
  if (/^gemini-2\.5/.test(id)) return { thinkingBudget: effort === "low" ? 1024 : effort === "medium" ? -1 : 16384 };
  return undefined;
}

async function callGemini(c: AiCall): Promise<AiReply> {
  const key = providerKey("gemini");
  const url = `${GEMINI()}/v1beta/models/${encodeURIComponent(c.model)}:generateContent`;
  const base = {
    systemInstruction: { parts: [{ text: c.system }] },
    contents: [{ role: "user", parts: [{ text: c.user }] }],
  };
  const thinking = geminiThinking(c.model, c.effort);
  const send = (gen: Record<string, unknown>) => () => post(url, { "x-goog-api-key": key }, { ...base, generationConfig: { maxOutputTokens: 32768, ...gen } });
  const json = await tryVariants("Gemini", [
    send({ responseMimeType: "application/json", responseJsonSchema: c.schema, ...(thinking ? { thinkingConfig: thinking } : {}) }),
    send({ responseMimeType: "application/json" }),
  ]);
  if (json?.promptFeedback?.blockReason) throw new AiError(`Gemini a bloqué la demande (${json.promptFeedback.blockReason}).`, 422);
  const cand = json?.candidates?.[0];
  if (!cand) throw new AiError("Gemini : réponse vide.");
  if (cand.finishReason === "MAX_TOKENS") throw new AiError("Réponse tronquée (limite de longueur). Réessayez avec un effort plus faible.");
  if (cand.finishReason && !["STOP", "FINISH_REASON_UNSPECIFIED"].includes(cand.finishReason)) {
    throw new AiError(`Gemini a interrompu la réponse (${cand.finishReason}).`, 422);
  }
  const text = (cand.content?.parts ?? []).filter((p: any) => !p.thought && typeof p.text === "string").map((p: any) => p.text).join("");
  const u = json.usageMetadata ?? {};
  return {
    text,
    model: json.modelVersion ?? c.model,
    usage: {
      inputTokens: u.promptTokenCount ?? 0,
      // Les tokens de réflexion sont facturés comme des tokens de sortie.
      outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
      cachedTokens: u.cachedContentTokenCount ?? 0,
    },
  };
}

// ---------------------------------------------------------------------------
// DeepSeek : API compatible OpenAI (chat/completions), mode JSON.

async function callDeepSeek(c: AiCall): Promise<AiReply> {
  const key = providerKey("deepseek");
  const url = `${DEEPSEEK()}/chat/completions`;
  const messages = [{ role: "system", content: c.system }, { role: "user", content: c.user }];
  const send = (extra: Record<string, unknown>) => () => post(url, { Authorization: `Bearer ${key}` }, { model: c.model, messages, max_tokens: 16000, stream: false, ...extra });
  // Mode JSON et mode réflexion ne vont pas bien ensemble : avec réflexion, le JSON est demandé dans le message.
  const variants = c.effort === "low"
    ? [send({ response_format: { type: "json_object" }, thinking: { type: "disabled" } }), send({ response_format: { type: "json_object" } })]
    : [send({ thinking: { type: "enabled" }, reasoning_effort: c.effort === "high" ? "high" : "medium" }), send({ thinking: { type: "enabled" } }), send({ response_format: { type: "json_object" } })];
  const json = await tryVariants("DeepSeek", variants);
  const choice = json?.choices?.[0];
  if (!choice) throw new AiError("DeepSeek : réponse vide.");
  if (choice.finish_reason === "length") throw new AiError("Réponse tronquée (limite de longueur). Réessayez avec un effort plus faible.");
  if (choice.finish_reason === "content_filter") throw new AiError("DeepSeek a filtré la réponse.", 422);
  const u = json.usage ?? {};
  return {
    text: String(choice.message?.content ?? ""),
    model: json.model ?? c.model,
    usage: { inputTokens: u.prompt_tokens ?? 0, outputTokens: u.completion_tokens ?? 0, cachedTokens: u.prompt_cache_hit_tokens ?? 0 },
  };
}

export function callModel(provider: AiProvider, c: AiCall) {
  return provider === "gemini" ? callGemini(c) : callDeepSeek(c);
}

/** Extrait l'objet JSON d'une réponse (tolère les blocs ```json et le texte autour). */
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try { return JSON.parse(t); } catch { /* on cherche l'objet */ }
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* illisible */ } }
  throw new AiError("Réponse illisible du modèle (JSON invalide). Réessayez ou changez de modèle.");
}

// ---------------------------------------------------------------------------
// Modèles disponibles avec la clé.

export async function listModels(provider: AiProvider): Promise<{ id: string; label?: string }[]> {
  const key = providerKey(provider);
  if (provider === "gemini") {
    const out: { id: string; label?: string }[] = [];
    let token = "";
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`${GEMINI()}/v1beta/models?pageSize=200${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(20_000) });
      const j: any = await res.json().catch(() => ({}));
      if (!res.ok) throw apiError("Gemini", res.status, j, "");
      for (const x of j.models ?? []) {
        const id = String(x.name ?? "").replace(/^models\//, "");
        if (/^gemini/.test(id) && (x.supportedGenerationMethods ?? []).includes("generateContent") && !/(image|tts|audio|live|embedding|robotics|computer)/i.test(id)) {
          out.push({ id, label: x.displayName });
        }
      }
      token = j.nextPageToken ?? "";
      if (!token) break;
    }
    return out;
  }
  const res = await fetch(`${DEEPSEEK()}/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok) throw apiError("DeepSeek", res.status, j, "");
  return (j.data ?? []).map((x: any) => ({ id: String(x.id) }));
}
