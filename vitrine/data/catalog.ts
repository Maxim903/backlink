// Demo catalog: fictional websites, to be replaced with your real partner websites
// (for example exported from your console). No domain names are shown, so no real website is implied.
import type { FormatId } from "./site";

export const THEMES = ["Home & garden", "Finance", "Travel", "Health & wellness", "Tech", "Food", "Law", "Sports"] as const;
export type Theme = (typeof THEMES)[number];

export type AudienceLevel = "local" | "national" | "niche";

export interface CatalogSite {
  id: string;
  name: string;
  kind: string;
  theme: Theme;
  audience: AudienceLevel;
  /** Estimated monthly visits. */
  traffic: number;
  /** Price per format, in US dollars; missing = format not offered. */
  prices: Partial<Record<FormatId, number>>;
  delayDays: number;
}

export const catalog: CatalogSite[] = [
  { id: "c1", name: "The Garden Notebook", kind: "Blog", theme: "Home & garden", audience: "national", traffic: 48_000, prices: { "link-insertion": 130, "guest-post": 230, "sponsored-post": 280 }, delayDays: 4 },
  { id: "c2", name: "Renovation Workshop", kind: "Trade media", theme: "Home & garden", audience: "niche", traffic: 21_000, prices: { "link-insertion": 95, "guest-post": 175 }, delayDays: 6 },
  { id: "c3", name: "Everyday Savings", kind: "Blog", theme: "Finance", audience: "national", traffic: 63_000, prices: { "link-insertion": 210, "sponsored-post": 410 }, delayDays: 7 },
  { id: "c4", name: "The Freelancer Journal", kind: "Media", theme: "Finance", audience: "niche", traffic: 34_000, prices: { "guest-post": 260, "sponsored-post": 350 }, delayDays: 5 },
  { id: "c5", name: "Slow Stopovers", kind: "Blog", theme: "Travel", audience: "national", traffic: 29_000, prices: { "link-insertion": 105, "guest-post": 185, "sponsored-post": 230 }, delayDays: 3 },
  { id: "c6", name: "Coastal Weekends", kind: "Regional site", theme: "Travel", audience: "local", traffic: 12_500, prices: { "link-insertion": 75, "sponsored-post": 150 }, delayDays: 4 },
  { id: "c7", name: "Breath & Motion", kind: "Blog", theme: "Health & wellness", audience: "national", traffic: 41_000, prices: { "link-insertion": 140, "guest-post": 240 }, delayDays: 6 },
  { id: "c8", name: "The Digital Lab", kind: "Trade media", theme: "Tech", audience: "niche", traffic: 57_000, prices: { "link-insertion": 195, "guest-post": 315, "sponsored-post": 380 }, delayDays: 8 },
  { id: "c9", name: "Seasonal Recipes", kind: "Blog", theme: "Food", audience: "national", traffic: 86_000, prices: { "link-insertion": 165, "sponsored-post": 325 }, delayDays: 5 },
  { id: "c10", name: "The Plain Law Guide", kind: "Information site", theme: "Law", audience: "national", traffic: 38_000, prices: { "link-insertion": 175, "guest-post": 285 }, delayDays: 9 },
  { id: "c11", name: "Running the City", kind: "Blog", theme: "Sports", audience: "national", traffic: 23_000, prices: { "link-insertion": 90, "guest-post": 165, "sponsored-post": 205 }, delayDays: 4 },
  { id: "c12", name: "Practical Living", kind: "Regional site", theme: "Home & garden", audience: "local", traffic: 15_000, prices: { "guest-post": 130, "sponsored-post": 165 }, delayDays: 3 },
];

export const AUDIENCE_LABEL: Record<AudienceLevel, string> = {
  local: "Local",
  national: "National",
  niche: "Niche",
};

export const PRICE_BANDS = [
  { id: "lt100", label: "Under $100", test: (p: number) => p < 100 },
  { id: "100-200", label: "$100 to $200", test: (p: number) => p >= 100 && p <= 200 },
  { id: "gt200", label: "Over $200", test: (p: number) => p > 200 },
] as const;

export const lowestPrice = (s: CatalogSite) => Math.min(...Object.values(s.prices).filter((v): v is number => typeof v === "number"));
