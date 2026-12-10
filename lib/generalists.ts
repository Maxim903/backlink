// Domaines généralistes exclus par défaut à l'étape 3 (modifiable dans la console).
export const DEFAULT_GENERALISTS = [
  "wikipedia.org", "fr.wikipedia.org", "wikimedia.org", "wiktionary.org",
  "youtube.com", "google.com", "google.fr", "facebook.com", "instagram.com",
  "twitter.com", "x.com", "linkedin.com", "pinterest.com", "pinterest.fr",
  "tiktok.com", "reddit.com", "quora.com", "amazon.fr", "amazon.com",
  "cdiscount.com", "fnac.com", "ebay.fr", "leboncoin.fr", "pagesjaunes.fr",
  "tripadvisor.fr", "yelp.fr", "apple.com", "microsoft.com", "larousse.fr",
  "lefigaro.fr", "lemonde.fr", "ouest-france.fr", "20minutes.fr", "francetvinfo.fr",
  "service-public.fr", "legifrance.gouv.fr", "doctissimo.fr", "commentcamarche.net",
  "indeed.com", "fr.indeed.com", "allocine.fr", "imdb.com", "spotify.com", "netflix.com",
];

/** Vrai si le domaine est un généraliste exclu (ou un de ses sous-domaines). */
export function isExcluded(domain: string, exclusions: string[]): boolean {
  return exclusions.some((ex) => domain === ex || domain.endsWith("." + ex));
}
