// Format probable des liens qu'un site source fait déjà vers la niche, déduit des backlinks
// récupérés à l'étape 4 (url de la page, ancre, texte autour, nombre de liens).
// Heuristique : indique quoi proposer au site (article sponsorisé, insertion dans un article…).

export type LinkFormat = "sponsorise" | "annuaire" | "sitewide" | "forum" | "article" | "autre";

export const FORMAT_LABEL: Record<LinkFormat, string> = {
  sponsorise: "Article sponsorisé",
  annuaire: "Annuaire / fiche",
  sitewide: "Lien sitewide (menu, pied de page)",
  forum: "Forum / commentaire",
  article: "Lien dans un article",
  autre: "Autre / page",
};

/** Ce qu'on peut proposer au site, selon le format observé. */
export const FORMAT_OFFER: Record<LinkFormat, string> = {
  sponsorise: "Proposer un article sponsorisé (le site en vend déjà)",
  annuaire: "Proposer une fiche / inscription payante ou gratuite",
  sitewide: "Partenariat (lien sur toutes les pages) : à éviter ou à négocier prudemment",
  forum: "Peu de valeur : participation au forum plutôt que vente",
  article: "Proposer un article sponsorisé ou l'insertion d'un lien dans un article existant",
  autre: "À vérifier à la main",
};

const SPONSORED = /(sponsor|partenaire|partenariat|partner|publi-?reportage|publireportage|advertorial|redactionnel|communique|communiqu%c3%a9|article-invite|guest-?post|tribune|contenu-de-marque|brand-?content|annonceur)/i;
const SPONSORED_TEXT = /(sponsoris|en partenariat|partenariat avec|publi-?reportage|article invité|contenu sponsoris|publicité|communiqué)/i;
const DIRECTORY = /(annuaire|directory|repertoire|répertoire|listing|pages-?jaunes|\/fiche[s]?\/|\/entreprise[s]?\/|\/societe[s]?\/|\/professionnel[s]?\/|\/avocat[s]?\/[a-z-]+-\d+)/i;
const FORUM = /(forum|viewtopic|showthread|\/topic[s]?\/|\/thread[s]?\/|\/discussion[s]?\/|#comment|\/comment[s]?\/|\/questions?\/)/i;
const ARTICLE = /(\/\d{4}\/\d{2}\/|\/blog\/|\/actualite[s]?\/|\/actu\/|\/news\/|\/article[s]?\/|\/conseil[s]?\/|\/guide[s]?\/|[a-z0-9]+-[a-z0-9]+-[a-z0-9]+-[a-z0-9]+|\.html?$)/i;

const norm = (v: unknown) =>
  typeof v === "string" ? v.toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/^www\./, "") : "";

export function classifyLink(b: { url_from?: string | null; anchor?: string | null; text_pre?: string | null; text_post?: string | null }): LinkFormat {
  const url = String(b.url_from ?? "").toLowerCase();
  const text = `${b.text_pre ?? ""} ${b.anchor ?? ""} ${b.text_post ?? ""}`;
  if (SPONSORED.test(url) || SPONSORED_TEXT.test(text)) return "sponsorise";
  if (DIRECTORY.test(url) || DIRECTORY.test(norm(url))) return "annuaire";
  if (FORUM.test(url)) return "forum";
  const path = url.replace(/^[a-z]+:\/\/[^/]+/, "");
  if (ARTICLE.test(path)) return "article";
  return "autre";
}

export interface SourceFormat {
  format: LinkFormat;
  /** Nombre de liens observés par format. */
  counts: Partial<Record<LinkFormat, number>>;
  links: number;
  /** Part de liens dofollow parmi ceux dont l'attribut est connu (0–1). */
  dofollowShare: number | null;
  examples: string[];
  lastSeen: string | null;
}

/**
 * Pour chaque domaine source, format probable d'après les backlinks de l'étape 4
 * (tous les domaines analysés : la source y apparaît comme domain_from).
 */
export function sourceFormats(backlinks: Record<string, { backlinks?: any[] } | undefined>): Map<string, SourceFormat> {
  // Liens regroupés par (source, domaine cible) pour détecter le sitewide.
  const bySource = new Map<string, { perTarget: Map<string, any[]> }>();
  for (const [target, data] of Object.entries(backlinks)) {
    for (const b of data?.backlinks ?? []) {
      const src = norm(b.domain_from ?? b.url_from);
      if (!src) continue;
      const s = bySource.get(src) ?? { perTarget: new Map<string, any[]>() };
      const list = s.perTarget.get(target) ?? [];
      list.push(b);
      s.perTarget.set(target, list);
      bySource.set(src, s);
    }
  }

  const out = new Map<string, SourceFormat>();
  for (const [src, { perTarget }] of bySource) {
    const counts: Partial<Record<LinkFormat, number>> = {};
    let links = 0, known = 0, dofollow = 0;
    let lastSeen: string | null = null;
    const examples: string[] = [];
    for (const list of perTarget.values()) {
      // Sitewide : beaucoup de pages différentes de la source avec la même ancre vers le même site.
      const pages = new Set(list.map((b) => b.url_from));
      const anchors = new Set(list.map((b) => String(b.anchor ?? "").trim().toLowerCase()));
      const sitewide = pages.size >= 5 && anchors.size <= 2;
      for (const b of list) {
        const f: LinkFormat = sitewide ? "sitewide" : classifyLink(b);
        counts[f] = (counts[f] ?? 0) + 1;
        links++;
        if (typeof b.dofollow === "boolean") { known++; if (b.dofollow) dofollow++; }
        const seen = b.last_seen ?? b.first_seen;
        if (typeof seen === "string" && (!lastSeen || seen > lastSeen)) lastSeen = seen;
        if (b.url_from && examples.length < 3 && !examples.includes(b.url_from)) examples.push(b.url_from);
      }
    }
    // Format dominant ; à égalité, le plus utile commercialement d'abord.
    const order: LinkFormat[] = ["sponsorise", "article", "annuaire", "sitewide", "forum", "autre"];
    const format = order.reduce((best, f) => ((counts[f] ?? 0) > (counts[best] ?? 0) ? f : best), order[0]);
    out.set(src, { format, counts, links, dofollowShare: known ? dofollow / known : null, examples, lastSeen });
  }
  return out;
}
