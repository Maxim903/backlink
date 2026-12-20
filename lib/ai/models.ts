// Modèles proposés pour l'agent commercial (API Anthropic), du moins cher au plus capable.
// Prix en dollars par million de tokens (entrée / sortie), tarifs publics de l'API.

export type AiModelId = "claude-haiku-5-5" | "claude-sonnet-5-5" | "claude-opus-5-5" | "claude-fable-5-2";
export type AiEffort = "low" | "medium" | "high";

export interface AiModel {
  id: AiModelId;
  label: string;
  input: number;
  output: number;
  note: string;
  /** Repli automatique côté serveur si le modèle refuse une requête. */
  fallback: boolean;
}

export const AI_MODELS: AiModel[] = [
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", input: 0.1, output: 0.5, fallback: false,
    note: "Très bon marché et rapide. Bien pour des relances simples en volume ; arguments moins fins." },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", input: 2, output: 10, fallback: true,
    note: "Bon équilibre qualité / prix pour rédiger beaucoup d'emails personnalisés." },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 (recommandé)", input: 4, output: 20, fallback: true,
    note: "Meilleure analyse des données et arguments les plus convaincants. Par défaut." },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2", input: 8, output: 40, fallback: true,
    note: "Le plus capable, deux fois le prix d'Opus. Utile pour les gros prospects ou les négociations délicates." },
];

export const DEFAULT_MODEL: AiModelId = "claude-opus-5-5";
export const DEFAULT_EFFORT: AiEffort = "medium";

export const EFFORT_LABEL: Record<AiEffort, string> = {
  low: "Rapide (réflexion courte)",
  medium: "Normal",
  high: "Approfondi (plus lent, plus cher)",
};

export const modelOf = (id: string) => AI_MODELS.find((m) => m.id === id);

/** Coût estimé d'un appel, en dollars. */
export function aiCost(model: string, usage: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }) {
  const m = modelOf(model);
  if (!m) return null;
  const inTok = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) * 1.25 + (usage.cache_read_input_tokens ?? 0) * 0.1;
  return (inTok * m.input + (usage.output_tokens ?? 0) * m.output) / 1_000_000;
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
