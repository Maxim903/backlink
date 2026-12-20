import { readFile } from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { AI_MODELS, SCHEMAS, SKILLS, aiCost, modelOf, type AiEffort, type SkillId } from "@/lib/ai/models";

// Agent commercial : un seul agent, une compétence (skill) par tâche.
// Chaque appel = instructions communes + fichier du skill (ai/skills/*.md) + dossier de données du prospect,
// avec une réponse JSON au format imposé.

export const runtime = "nodejs";
export const maxDuration = 300;

const SKILL_DIR = path.join(process.cwd(), "ai", "skills");
const EFFORTS: AiEffort[] = ["low", "medium", "high"];

async function skillText(id: string) {
  return readFile(path.join(SKILL_DIR, `${id}.md`), "utf8");
}

export async function GET() {
  return NextResponse.json({ configured: Boolean(process.env.ANTHROPIC_API_KEY), models: AI_MODELS, skills: SKILLS });
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "ANTHROPIC_API_KEY absente : ajoutez-la dans les variables d'environnement Vercel puis redéployez." }, { status: 503 });
  }
  let body: { skill?: string; model?: string; effort?: string; dossier?: unknown; consigne?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Requête invalide." }, { status: 400 }); }

  const skill = SKILLS.find((s) => s.id === body.skill)?.id as SkillId | undefined;
  const model = modelOf(String(body.model ?? ""));
  const effort = EFFORTS.includes(body.effort as AiEffort) ? (body.effort as AiEffort) : "medium";
  if (!skill) return NextResponse.json({ error: "Skill inconnu." }, { status: 400 });
  if (!model) return NextResponse.json({ error: "Modèle non proposé." }, { status: 400 });
  if (!body.dossier || typeof body.dossier !== "object") return NextResponse.json({ error: "Dossier manquant." }, { status: 400 });
  const dossier = JSON.stringify(body.dossier, null, 1);
  if (dossier.length > 400_000) return NextResponse.json({ error: "Dossier trop volumineux." }, { status: 413 });

  const [common, specific] = await Promise.all([skillText("_commun"), skillText(skill)]);
  const consigne = typeof body.consigne === "string" && body.consigne.trim() ? body.consigne.trim().slice(0, 2000) : "";

  const client = new Anthropic();
  try {
    const res = await client.beta.messages.create({
      model: model.id,
      max_tokens: 16000,
      // Instructions stables en premier, mises en cache entre les appels.
      system: [
        { type: "text", text: common },
        { type: "text", text: specific, cache_control: { type: "ephemeral" } },
      ],
      messages: [
        {
          role: "user",
          content:
            `<dossier>\n${dossier}\n</dossier>\n\n` +
            (consigne ? `<consigne>\n${consigne}\n</consigne>\n\n` : "") +
            `Applique le skill « ${SKILLS.find((s) => s.id === skill)!.label} » à ce dossier.`,
        },
      ],
      output_config: { effort, format: { type: "json_schema", schema: SCHEMAS[skill] } },
      ...(model.fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    });

    if (res.stop_reason === "refusal") {
      return NextResponse.json({ error: "Le modèle a refusé cette demande. Reformulez la consigne ou essayez un autre modèle." }, { status: 422 });
    }
    if (res.stop_reason === "max_tokens") {
      return NextResponse.json({ error: "Réponse tronquée (limite de longueur atteinte). Réessayez avec un effort plus faible." }, { status: 502 });
    }
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    let result: unknown;
    try { result = JSON.parse(text); } catch { return NextResponse.json({ error: "Réponse illisible du modèle." }, { status: 502 }); }

    return NextResponse.json({
      skill,
      model: res.model,
      effort,
      result,
      usage: res.usage,
      costUsd: aiCost(res.model, res.usage) ?? aiCost(model.id, res.usage),
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "Clé ANTHROPIC_API_KEY refusée." }, { status: 502 });
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "Limite de débit de l'API atteinte : réessayez dans une minute." }, { status: 429 });
    if (e instanceof Anthropic.APIError) return NextResponse.json({ error: `API Anthropic ${e.status ?? ""} : ${e.message}` }, { status: 502 });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
