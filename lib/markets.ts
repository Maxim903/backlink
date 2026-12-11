// Marchés courants (location_code / language_code DataForSEO).
// Vérifiez dans la doc DataForSEO Labs que le couple est disponible pour vos endpoints.
export interface Market { label: string; locationCode: number; languageCode: string }

export const MARKETS: Market[] = [
  { label: "France", locationCode: 2250, languageCode: "fr" },
  { label: "Belgique (FR)", locationCode: 2056, languageCode: "fr" },
  { label: "Belgique (NL)", locationCode: 2056, languageCode: "nl" },
  { label: "Suisse (FR)", locationCode: 2756, languageCode: "fr" },
  { label: "Suisse (DE)", locationCode: 2756, languageCode: "de" },
  { label: "Canada (FR)", locationCode: 2124, languageCode: "fr" },
  { label: "Canada (EN)", locationCode: 2124, languageCode: "en" },
  { label: "Luxembourg (FR)", locationCode: 2442, languageCode: "fr" },
  { label: "Maroc (FR)", locationCode: 2504, languageCode: "fr" },
  { label: "États-Unis", locationCode: 2840, languageCode: "en" },
  { label: "Royaume-Uni", locationCode: 2826, languageCode: "en" },
  { label: "Allemagne", locationCode: 2276, languageCode: "de" },
  { label: "Espagne", locationCode: 2724, languageCode: "es" },
  { label: "Italie", locationCode: 2380, languageCode: "it" },
];

export function marketLabel(locationCode: number, languageCode: string): string {
  return (
    MARKETS.find((m) => m.locationCode === locationCode && m.languageCode === languageCode)?.label ??
    `${locationCode}/${languageCode}`
  );
}
