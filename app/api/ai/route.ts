import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { PROVIDER_LABEL, SCHEMAS, SKILLS, aiCost, parseModelKey, type AiEffort, type AiProvider, type SkillId } from "@/lib/ai/models";
import { AiError, callModel, extractJson, listModels, providerKey } from "@/lib/ai/providers";

// Agent commercial : un seul agent, une compétence (skill) par tâche.
// Chaque appel = instructions communes + fichier du skill (ai/skills/*.md) + dossier de données du prospect,
// avec une réponse JSON au format imposé. Fournisseurs : Gemini et DeepSeek.

export const runtime = "nodejs";
export const maxDuration = 300;

const SKILL_DIR = path.join(process.cwd(), "ai", "skills");
const EFFORTS: AiEffort[] = ["low", "medium", "high"];
const PROVIDERS = Object.keys(PROVIDER_LABEL) as AiProvider[];

const skillText = (id: string) => readFile(path.join(SKILL_DIR, `${id}.md`), "utf8");

/** GET : fournisseurs configurés. GET ?models=gemini|deepseek : modèles disponibles avec la clé. */
export async function GET(req: Request) {
  const list = new URL(req.url).searchParams.get("models") as AiProvider | null;
  if (list) {
    if (!PROVIDERS.includes(list)) return NextResponse.json({ error: "Fournisseur inconnu." }, { status: 400 });
    if (!providerKey(list)) return NextResponse.json({ error: `Clé ${list === "gemini" ? "GEMINI_API_KEY" : "DEEPSEEK_API_KEY"} absente.` }, { status: 503 });
    try { return NextResponse.json({ models: await listModels(list) }); }
    catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: e instanceof AiError ? e.status : 502 }); }
  }
  const providers = Object.fromEntries(PROVIDERS.map((p) => [p, Boolean(providerKey(p))]));
  return NextResponse.json({ configured: Object.values(providers).some(Boolean), providers, skills: SKILLS });
}

export async function POST(req: Request) {
  let body: { skill?: string; model?: string; effort?: string; dossier?: unknown; consigne?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Requête invalide." }, { status: 400 }); }

  const skill = SKILLS.find((s) => s.id === body.skill)?.id as SkillId | undefined;
  const model = parseModelKey(String(body.model ?? ""));
  const effort = EFFORTS.includes(body.effort as AiEffort) ? (body.effort as AiEffort) : "medium";
  if (!skill) return NextResponse.json({ error: "Skill inconnu." }, { status: 400 });
  if (!model) return NextResponse.json({ error: "Modèle invalide (format attendu : gemini:identifiant ou deepseek:identifiant)." }, { status: 400 });
  if (!providerKey(model.provider)) {
    const env = model.provider === "gemini" ? "GEMINI_API_KEY" : "DEEPSEEK_API_KEY";
    return NextResponse.json({ error: `${env} absente : ajoutez-la dans les variables d'environnement Vercel puis redéployez.` }, { status: 503 });
  }
  if (!body.dossier || typeof body.dossier !== "object") return NextResponse.json({ error: "Dossier manquant." }, { status: 400 });
  const dossier = JSON.stringify(body.dossier, null, 1);
  if (dossier.length > 400_000) return NextResponse.json({ error: "Dossier trop volumineux." }, { status: 413 });

  const [common, specific] = await Promise.all([skillText("_commun"), skillText(skill)]);
  const consigne = typeof body.consigne === "string" && body.consigne.trim() ? body.consigne.trim().slice(0, 2000) : "";
  const schema = SCHEMAS[skill];
  const label = SKILLS.find((s) => s.id === skill)!.label;

  try {
    const reply = await callModel(model.provider, {
      model: model.id,
      effort,
      schema,
      system: `${common}\n\n${specific}`,
      user:
        `<dossier>\n${dossier}\n</dossier>\n\n` +
        (consigne ? `<consigne>\n${consigne}\n</consigne>\n\n` : "") +
        `Applique le skill « ${label} » à ce dossier. Réponds uniquement par un objet JSON (sans texte autour) ` +
        `conforme à ce schéma JSON :\n${JSON.stringify(schema)}`,
    });
    const result = normalize(skill, extractJson(reply.text));
    const key = `${model.provider}:${model.id}`;
    return NextResponse.json({ skill, model: key, servedBy: reply.model, effort, result, usage: reply.usage, costUsd: aiCost(key, reply.usage) });
  } catch (e) {
    if (e instanceof AiError) return NextResponse.json({ error: e.message }, { status: e.status });
    const msg = (e as Error).name === "TimeoutError" ? "Le modèle a mis trop de temps à répondre." : (e as Error).message;
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}

/** Contrôle et complète la réponse : champs manquants → valeurs vides, pour que l'interface ne casse pas. */
function normalize(skill: SkillId, raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new AiError("Réponse du modèle au mauvais format.");
  const o = raw as Record<string, any>;
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
  if (skill === "analyse") {
    const score = Math.max(0, Math.min(100, Math.round(Number(o.score) || 0)));
    if (!o.synthese && !arr(o.arguments).length) throw new AiError("Analyse vide : réessayez ou changez de modèle.");
    return {
      synthese: str(o.synthese), profil: str(o.profil), angle: str(o.angle),
      arguments: arr(o.arguments).map((a: any) => ({ titre: str(a?.titre), preuve: str(a?.preuve), benefice: str(a?.benefice) })),
      accroches: arr(o.accroches).map(str),
      objections: arr(o.objections).map((a: any) => ({ objection: str(a?.objection), reponse: str(a?.reponse) })),
      offre_recommandee: str(o.offre_recommandee), score, justification_score: str(o.justification_score),
      donnees_manquantes: arr(o.donnees_manquantes).map(str),
    };
  }
  const objets = arr(o.objets).map((x: any) => (typeof x === "string" ? { objet: x, approche: "" } : { objet: str(x?.objet), approche: str(x?.approche) })).filter((x) => x.objet);
  if (!objets.length || !str(o.corps).trim()) throw new AiError("Email incomplet dans la réponse : réessayez ou changez de modèle.");
  return {
    objets, corps: str(o.corps), strategie: str(o.strategie), prochaine_etape: str(o.prochaine_etape),
    relance_dans_jours: Math.max(0, Math.min(60, Math.round(Number(o.relance_dans_jours) || 0))),
  };
}
