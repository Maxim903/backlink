// Pertinence d'un site pour le netlinking, à partir de son trafic organique total estimé.
//
// Idée : les sites géants (presse nationale, annuaires, marketplaces…) ont beaucoup de trafic
// mais ne sont ni spécialisés ni accessibles pour du netlinking. On cherche des sites :
//   - dans une fourchette de trafic total (ni trop petits, ni géants),
//   - dont une part importante des mots-clés concerne la niche (spécialisation),
//   - avec une autorité correcte (rank backlinks), si elle est connue.

export type Profile = "cible" | "geant" | "petit" | "generaliste" | "inconnu";

export const PROFILE_LABEL: Record<Profile, string> = {
  cible: "Cible netlinking",
  generaliste: "Peu spécialisé",
  geant: "Trop gros",
  petit: "Trop petit",
  inconnu: "Trafic inconnu",
};

export interface Thresholds {
  /** Trafic organique mensuel total minimum. */
  trafficMin: number;
  /** Trafic organique mensuel total maximum (au-delà : site géant). */
  trafficMax: number;
  /** Part minimale des mots-clés du site qui sont dans la niche (0–1). */
  minShare: number;
}

export interface SiteMetrics {
  /** Mots-clés de la niche sur lesquels le site se positionne. */
  nicheKeywords: number;
  totalEtv?: number | null;
  totalKeywords?: number | null;
  rank?: number | null;
}

/** Part des mots-clés du site qui appartiennent à la niche (null si inconnu). */
export function nicheShare(m: SiteMetrics): number | null {
  if (!m.totalKeywords) return null;
  return Math.min(1, m.nicheKeywords / m.totalKeywords);
}

export function profileOf(m: SiteMetrics, t: Thresholds): Profile {
  if (m.totalEtv == null) return "inconnu";
  if (m.totalEtv > t.trafficMax) return "geant";
  if (m.totalEtv < t.trafficMin) return "petit";
  const share = nicheShare(m);
  return share != null && share >= t.minShare ? "cible" : "generaliste";
}

/**
 * Score 0–100 :
 *   50 % spécialisation (part de mots-clés dans la niche ; plein score à 3× le seuil),
 *   35 % adéquation du trafic à la fourchette (nulle à 3× hors fourchette),
 *   15 % autorité (rank backlinks / 500, plafonné ; 0,5 si inconnu).
 */
export function netlinkingScore(m: SiteMetrics, t: Thresholds): number | null {
  if (m.totalEtv == null) return null;
  const share = nicheShare(m) ?? 0;
  const spec = Math.min(1, share / Math.max(0.01, t.minShare * 3));
  const etv = Math.max(1, m.totalEtv);
  let band = 1;
  if (etv < t.trafficMin) band = Math.max(0, 1 - 2 * Math.log10(t.trafficMin / etv));
  else if (etv > t.trafficMax) band = Math.max(0, 1 - 2 * Math.log10(etv / t.trafficMax));
  const auth = m.rank == null ? 0.5 : Math.min(1, m.rank / 500);
  return Math.round(100 * (0.5 * spec + 0.35 * band + 0.15 * auth));
}
