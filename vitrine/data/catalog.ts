// Catalogue de démonstration : sites fictifs, à remplacer par vos sites partenaires réels
// (par exemple exportés depuis votre console). Aucun nom de domaine n'est indiqué pour ne pas désigner de site existant.
import type { FormatId } from "./site";

export const THEMES = ["Maison et jardin", "Finance", "Voyage", "Santé et bien-être", "Tech", "Cuisine", "Droit", "Sport"] as const;
export type Theme = (typeof THEMES)[number];

export type AudienceLevel = "locale" | "nationale" | "spécialisée";

export interface CatalogSite {
  id: string;
  name: string;
  kind: string;
  theme: Theme;
  audience: AudienceLevel;
  /** Visites mensuelles estimées. */
  traffic: number;
  /** Prix par format, en euros HT ; absent = format non proposé. */
  prices: Partial<Record<FormatId, number>>;
  delayDays: number;
}

export const catalog: CatalogSite[] = [
  { id: "c1", name: "Carnet du jardinier", kind: "Blog", theme: "Maison et jardin", audience: "nationale", traffic: 48_000, prices: { "mise-a-jour": 120, "article-invite": 210, "article-sponsorise": 260 }, delayDays: 4 },
  { id: "c2", name: "L'Atelier rénovation", kind: "Média spécialisé", theme: "Maison et jardin", audience: "spécialisée", traffic: 21_000, prices: { "mise-a-jour": 90, "article-invite": 160 }, delayDays: 6 },
  { id: "c3", name: "Épargne au quotidien", kind: "Blog", theme: "Finance", audience: "nationale", traffic: 63_000, prices: { "mise-a-jour": 190, "article-sponsorise": 380 }, delayDays: 7 },
  { id: "c4", name: "Le Journal des indépendants", kind: "Média", theme: "Finance", audience: "spécialisée", traffic: 34_000, prices: { "article-invite": 240, "article-sponsorise": 320 }, delayDays: 5 },
  { id: "c5", name: "Escales lentes", kind: "Blog", theme: "Voyage", audience: "nationale", traffic: 29_000, prices: { "mise-a-jour": 95, "article-invite": 170, "article-sponsorise": 210 }, delayDays: 3 },
  { id: "c6", name: "Bretagne en week-end", kind: "Site régional", theme: "Voyage", audience: "locale", traffic: 12_500, prices: { "mise-a-jour": 70, "article-sponsorise": 140 }, delayDays: 4 },
  { id: "c7", name: "Souffle et mouvement", kind: "Blog", theme: "Santé et bien-être", audience: "nationale", traffic: 41_000, prices: { "mise-a-jour": 130, "article-invite": 220 }, delayDays: 6 },
  { id: "c8", name: "Le Labo numérique", kind: "Média spécialisé", theme: "Tech", audience: "spécialisée", traffic: 57_000, prices: { "mise-a-jour": 180, "article-invite": 290, "article-sponsorise": 350 }, delayDays: 8 },
  { id: "c9", name: "Recettes de saison", kind: "Blog", theme: "Cuisine", audience: "nationale", traffic: 86_000, prices: { "mise-a-jour": 150, "article-sponsorise": 300 }, delayDays: 5 },
  { id: "c10", name: "Le Guide du justiciable", kind: "Site d'information", theme: "Droit", audience: "nationale", traffic: 38_000, prices: { "mise-a-jour": 160, "article-invite": 260 }, delayDays: 9 },
  { id: "c11", name: "Courir en ville", kind: "Blog", theme: "Sport", audience: "nationale", traffic: 23_000, prices: { "mise-a-jour": 85, "article-invite": 150, "article-sponsorise": 190 }, delayDays: 4 },
  { id: "c12", name: "Lyon pratique", kind: "Site régional", theme: "Maison et jardin", audience: "locale", traffic: 15_000, prices: { "article-invite": 120, "article-sponsorise": 150 }, delayDays: 3 },
];

export const AUDIENCE_LABEL: Record<AudienceLevel, string> = {
  locale: "Audience locale",
  nationale: "Audience nationale",
  spécialisée: "Audience spécialisée",
};

export const PRICE_BANDS = [
  { id: "lt100", label: "Moins de 100 €", test: (p: number) => p < 100 },
  { id: "100-200", label: "100 à 200 €", test: (p: number) => p >= 100 && p <= 200 },
  { id: "gt200", label: "Plus de 200 €", test: (p: number) => p > 200 },
] as const;

export const lowestPrice = (s: CatalogSite) => Math.min(...Object.values(s.prices).filter((v): v is number => typeof v === "number"));
