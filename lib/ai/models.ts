// Modèles proposés pour l'agent commercial : Google Gemini et DeepSeek, appelés par leur API.
// Un modèle est désigné par « fournisseur:identifiant » (ex. gemini:gemini-3.1-pro-preview).
// Les identifiants et les prix évoluent souvent : la console peut lister les modèles réellement
// disponibles avec vos clés (CRM → Modèles et réglages), et accepte un identifiant saisi à la main.

export type AiProvider = "gemini" | "deepseek";
export type AiEffort = "low" | "medium" | "high";

export const PROVIDER_LABEL: Record<AiProvider, string> = { gemini: "Google Gemini", deepseek: "DeepSeek" };
export const PROVIDER_ENV: Record<AiProvider, string> = { gemini: "GEMINI_API_KEY", deepseek: "DEEPSEEK_API_KEY" };

export interface AiModel {
  key: string;
  provider: AiProvider;
  id: string;
  label: string;
  /** Prix indicatifs en dollars par million de tokens (entrée / sortie) ; null si inconnu. */
  input: number | null;
  output: number | null;
  note: string;
}

const m = (provider: AiProvider, id: string, label: string, input: number | null, output: number | null, note: string): AiModel =>
  ({ key: `${provider}:${id}`, provider, id, label, input, output, note });

export const AI_MODELS: AiModel[] = [
  m("gemini", "gemini-3.1-pro-preview", "Gemini 3.1 Pro (recommandé)", 2, 12,
    "Meilleure analyse des données et arguments les plus fins. Par défaut."),
  m("gemini", "gemini-3-flash-preview", "Gemini 3 Flash", 0.5, 3,
    "Rapide et bon marché, bonne qualité de rédaction : bien pour les relances en volume."),
  m("gemini", "gemini-2.5-flash", "Gemini 2.5 Flash (stable)", 0.3, 2.5,
    "Ancienne génération, version stable : solution de repli si un modèle « preview » est retiré."),
  m("deepseek", "deepseek-v4-pro", "DeepSeek V4 Pro", null, null,
    "Très bon rapport qualité / prix pour l'analyse. Serveurs en Chine (voir la note sur les données)."),
  m("deepseek", "deepseek-v4-flash", "DeepSeek V4 Flash", 0.14, 0.28,
    "Le moins cher : rédaction en volume. Serveurs en Chine (voir la note sur les données)."),
];

export const DEFAULT_MODEL = AI_MODELS[0].key;
export const DEFAULT_EFFORT: AiEffort = "medium";

export const EFFORT_LABEL: Record<AiEffort, string> = {
  low: "Rapide (réflexion courte)",
  medium: "Normal",
  high: "Approfondi (plus lent, plus cher)",
};

/** « gemini:xxx » → { provider, id } ; null si le fournisseur est inconnu. */
export function parseModelKey(key: string): { provider: AiProvider; id: string } | null {
  const i = key.indexOf(":");
  const provider = key.slice(0, i) as AiProvider;
  const id = key.slice(i + 1).trim();
  if (i < 1 || !(provider in PROVIDER_LABEL) || !/^[\w.\-/]{2,80}$/.test(id)) return null;
  return { provider, id };
}

export const modelOf = (key: string) => AI_MODELS.find((x) => x.key === key);

export function modelLabel(key: string) {
  const known = modelOf(key);
  if (known) return known.label;
  const p = parseModelKey(key);
  return p ? `${PROVIDER_LABEL[p.provider]} · ${p.id}` : key;
}

export interface AiUsage { inputTokens: number; outputTokens: number; cachedTokens?: number }

/** Coût estimé d'un appel en dollars (null si le prix du modèle n'est pas connu). */
export function aiCost(key: string, u: AiUsage) {
  const x = modelOf(key);
  if (!x || x.input == null || x.output == null) return null;
  return (u.inputTokens * x.input + u.outputTokens * x.output) / 1_000_000;
}

// ---------------------------------------------------------------------------
// Skills : une tâche = un fichier d'instructions dans ai/skills/ + un format de réponse.

export type SkillId = "analyse" | "premier-contact" | "relance" | "reponse";

export const SKILLS: { id: SkillId; label: string; description: string }[] = [
  { id: "analyse", label: "Analyse et arguments", description: "Lit le dossier de données et construit l'argumentaire : angle, preuves, accroches, objections, offre, score." },
  { id: "premier-contact", label: "Premier contact", description: "Rédige le premier email et 3 objets à tester." },
  { id: "relance", label: "Relance", description: "Rédige la relance suivante avec un nouvel angle et 3 objets." },
  { id: "reponse", label: "Réponse au prospect", description: "Répond à la réponse ou à l'objection du prospect et fait avancer la négociation." },
];
export const SKILL_LABEL = Object.fromEntries(SKILLS.map((s) => [s.id, s.label])) as Record<SkillId, string>;

export interface AnalysisResult {
  synthese: string;
  profil: string;
  angle: string;
  arguments: { titre: string; preuve: string; benefice: string }[];
  accroches: string[];
  objections: { objection: string; reponse: string }[];
  offre_recommandee: string;
  score: number;
  justification_score: string;
  donnees_manquantes: string[];
}

export interface EmailResult {
  objets: { objet: string; approche: string }[];
  corps: string;
  strategie: string;
  prochaine_etape: string;
  relance_dans_jours: number;
}

const str = { type: "string" } as const;
const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

export const SCHEMAS: Record<SkillId, Record<string, unknown>> = {
  analyse: obj({
    synthese: str,
    profil: str,
    angle: str,
    arguments: { type: "array", items: obj({ titre: str, preuve: str, benefice: str }) },
    accroches: { type: "array", items: str },
    objections: { type: "array", items: obj({ objection: str, reponse: str }) },
    offre_recommandee: str,
    score: { type: "integer" },
    justification_score: str,
    donnees_manquantes: { type: "array", items: str },
  }),
  "premier-contact": emailSchema(),
  relance: emailSchema(),
  reponse: emailSchema(),
};

function emailSchema() {
  return obj({
    objets: { type: "array", items: obj({ objet: str, approche: str }) },
    corps: str,
    strategie: str,
    prochaine_etape: str,
    relance_dans_jours: { type: "integer" },
  });
}
