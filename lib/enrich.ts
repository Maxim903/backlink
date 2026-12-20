// Enrichissement des domaines (sources et cibles) avant import dans le CRM :
//   1. WHOIS DataForSEO (domain_analytics/whois/overview/live) : âge, expiration, registrar, statut,
//      trafic et backlinks. Le WHOIS DataForSEO ne contient pas les coordonnées du titulaire.
//   2. Pages du site, lues d'abord directement par le serveur de la console (gratuit, /api/page), puis
//      par DataForSEO en secours (on_page/content_parsing/live) : accueil, puis pages contact, mentions légales,
//      publicité / partenariat. On y relève emails, téléphones, réseaux sociaux, société, SIREN,
//      directeur de la publication.

export type EnrichKind = "source" | "cible";
export type PageKind = "accueil" | "contact" | "mentions" | "publicite" | "apropos";
/** Lecture d'une page : directe par le serveur de la console (gratuite) ou par DataForSEO (payante). */
export type PageVia = "direct" | "dataforseo" | "dataforseo-js";
export interface PageRead { url: string; kind: PageKind; item?: any; error?: string; via?: PageVia }

export interface WhoisInfo {
  at: string;
  found: boolean;
  created?: string;
  expires?: string;
  changed?: string;
  registrar?: string | null;
  registered?: boolean;
  status?: string[];
  etv?: number | null;
  keywords?: number | null;
  referring?: number | null;
  backlinks?: number | null;
  dofollow?: number | null;
}

export interface ContactInfo {
  at: string;
  pages: { url: string; kind: PageKind; ok: boolean; error?: string; via?: PageVia }[];
  emails: string[];
  bestEmail?: string;
  phones: string[];
  contactUrl?: string;
  legalUrl?: string;
  adsUrl?: string;
  company?: string;
  siren?: string;
  director?: string;
  socials: string[];
}

export interface Enrichment { whois?: WhoisInfo; contacts?: ContactInfo }

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const day = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 10) : undefined);

export const hostOf = (u: string) => {
  try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; }
};

// ---------------------------------------------------------------------------
// WHOIS

export function parseWhois(item: any, at: string): WhoisInfo {
  const org = item?.metrics?.organic ?? {};
  const bl = item?.backlinks_info ?? {};
  return {
    at,
    found: true,
    created: day(item?.created_datetime),
    expires: day(item?.expiration_datetime),
    changed: day(item?.changed_datetime ?? item?.updated_datetime),
    registrar: item?.registrar ?? null,
    registered: typeof item?.registered === "boolean" ? item.registered : undefined,
    status: Array.isArray(item?.epp_status_codes) ? item.epp_status_codes.map(String) : undefined,
    etv: num(org.etv),
    keywords: num(org.count),
    referring: num(bl.referring_domains),
    backlinks: num(bl.backlinks),
    dofollow: num(bl.dofollow),
  };
}

/** Âge du domaine en années (1 décimale). */
export function domainAge(created?: string, now = Date.now()): number | null {
  if (!created) return null;
  const t = Date.parse(created);
  return Number.isFinite(t) ? Math.round(((now - t) / (365.25 * 86_400_000)) * 10) / 10 : null;
}

/** Signaux d'alerte : domaine expiré, expirant bientôt, très récent. */
export function whoisFlags(w?: WhoisInfo, now = Date.now()): string[] {
  if (!w?.found) return [];
  const out: string[] = [];
  if (w.registered === false) out.push("expiré");
  if (w.expires) {
    const days = (Date.parse(w.expires) - now) / 86_400_000;
    if (days >= 0 && days < 45) out.push("expire bientôt");
  }
  const age = domainAge(w.created, now);
  if (age != null && age < 1) out.push("domaine récent");
  return out;
}

// ---------------------------------------------------------------------------
// Pages du site

const PAGE_PATTERNS: [PageKind, RegExp][] = [
  ["publicite", /(publicit|annonceur|advertis|partenariat|partenaires?\b|sponsor|media-?kit|kit-?media|tarifs?-pub|collaborer|travailler-avec|work-with-us|redaction-web|article-sponsoris)/i],
  ["contact", /(contact|nous-ecrire|ecrivez-nous|joindre)/i],
  ["mentions", /(mentions[-_ ]?l[eé]gales|informations[-_ ]l[eé]gales|legal|impressum|qui-edite)/i],
  ["apropos", /(qui-sommes-nous|a-propos|about|notre-equipe|equipe|la-redaction|cabinet\/?$)/i],
];

/** Collecte récursive des textes et liens d'une réponse content_parsing (le format exact peut évoluer). */
export function walkContent(node: unknown, out = { texts: [] as string[], links: [] as { url: string; text: string }[] }) {
  if (Array.isArray(node)) { node.forEach((n) => walkContent(n, out)); return out; }
  if (!node || typeof node !== "object") return out;
  const o = node as Record<string, unknown>;
  if (typeof o.text === "string" && o.text.trim()) out.texts.push(o.text);
  if (typeof o.url === "string") out.links.push({ url: o.url, text: typeof o.text === "string" ? o.text : typeof o.anchor === "string" ? o.anchor : "" });
  for (const [k, v] of Object.entries(o)) if (k !== "text" && k !== "url" && v && typeof v === "object") walkContent(v, out);
  return out;
}

/** Liens d'une page en markdown : [texte](url). */
function markdownLinks(md: string) {
  const out: { url: string; text: string }[] = [];
  for (const m of md.matchAll(/\[([^\]]{0,200})\]\(([^)\s]+)/g)) out.push({ text: m[1], url: m[2] });
  return out;
}

const EMAIL_RE = /[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}/gi;
const BAD_EMAIL = /(\.(png|jpe?g|gif|svg|webp|css|js)$|@\dx|sentry|wixpress|example\.(com|fr)|domain\.(com|fr)|votre-?(email|adresse)|email@|nom@|prenom|yourname|u003e|@sentry)/i;

/** Emails d'un texte, y compris les formes masquées « contact [at] site [dot] fr ». */
export function extractEmails(text: string): string[] {
  const t = text
    .replace(/\s*(\[|\(|\{)\s*(at|arobase|@)\s*(\]|\)|\})\s*/gi, "@")
    .replace(/\s+(at|arobase)\s+/gi, "@")
    .replace(/\s*(\[|\(|\{)\s*(dot|point)\s*(\]|\)|\})\s*/gi, ".");
  return [...new Set((t.match(EMAIL_RE) ?? []).map((e) => e.toLowerCase().replace(/^mailto:/, "").replace(/\.$/, "")))].filter((e) => !BAD_EMAIL.test(e));
}

/** Téléphones français (fixes et mobiles), normalisés « 01 23 45 67 89 ». */
export function extractPhones(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/(?:(?:\+|00)33[\s.-]?(?:\(0\))?[\s.-]?|\b0)([1-9])(?:[\s.-]?(\d{2})){4}\b/g)) {
    const digits = m[0].replace(/\D/g, "").replace(/^(0033|33)/, "0");
    const d = digits.startsWith("0") ? digits : `0${digits}`;
    if (d.length === 10) out.add(d.replace(/(\d{2})(?=\d)/g, "$1 "));
  }
  return [...out];
}

const SOCIAL = /^https?:\/\/(www\.)?(linkedin\.com\/(company|in)\/|facebook\.com\/|instagram\.com\/|x\.com\/|twitter\.com\/|youtube\.com\/|tiktok\.com\/@)/i;
const SOCIAL_SKIP = /(sharer|share\?|intent\/|\/dialog\/|\/plugins\/|\/hashtag\/|\/share)/i;

/** Mentions légales : SIREN, directeur de la publication, société éditrice (heuristiques). */
export function legalFacts(text: string): { siren?: string; director?: string; company?: string } {
  const out: { siren?: string; director?: string; company?: string } = {};
  // Avant l'hébergeur, pour ne pas prendre ses coordonnées.
  const editorPart = text.split(/h[ée]berg(?:é|e|eur|ement)/i)[0] || text;
  const siren = editorPart.match(/\b(?:SIREN|SIRET|RCS|R\.C\.S\.?)\b[^0-9]{0,40}(\d{3}[\s.]?\d{3}[\s.]?\d{3})(?:[\s.]?\d{5})?/i);
  if (siren) out.siren = siren[1].replace(/\D/g, "");
  const dir = text.match(/(?:[Dd]irecteur|[Dd]irectrice|[Rr]esponsable)\s+(?:de\s+(?:la\s+)?)?[Pp]ublication\s*[:\-–]?\s*(?:est\s+)?(?:M\.|Mme|Monsieur|Madame|Me|Maître)?\s*([A-ZÀ-Ý][\p{L}'’-]+(?:[ \t]+[A-ZÀ-Ý][\p{L}'’-]+){0,3})/u);
  if (dir) out.director = dir[1].trim();
  const comp = editorPart.match(/(?:[ée]dit[ée]e?\s+par|[ée]diteur(?:\s+du\s+site)?|raison\s+sociale|d[ée]nomination(?:\s+sociale)?)\s*[:\-–]?\s*(?:la\s+soci[ée]t[ée]\s+)?([^\n,;:()]{3,70}?)(?=\s*(?:[,;:()\n]|\.\s|\.$|\bau capital\b|\bRCS\b|\bSIRE[NT]\b|$))/i);
  if (comp) out.company = comp[1].replace(/\s+/g, " ").trim().replace(/[.\s]+$/, "");
  return out;
}

/** Meilleur email pour prospecter, selon le rôle du domaine. */
export function rankEmails(emails: string[], domain: string, kind: EnrichKind): string[] {
  const root = domain.replace(/^www\./, "");
  const good = kind === "source"
    ? /^(publicite|pub|ads|annonce|annonceurs|partenariat|partenaires?|partners?|sponsor|marketing|redaction|redac|editor|contact|hello|bonjour|info|infos)\b/
    : /^(contact|direction|dirigeant|marketing|communication|com|info|infos|hello|bonjour|accueil|cabinet|secretariat)\b/;
  const bad = /^(no-?reply|ne-?pas-?repondre|dpo|rgpd|gdpr|privacy|donnees|cnil|abuse|postmaster|hostmaster|webmaster|support|sav|jobs|job|recrutement|candidature|rh|factur|compta|billing|unsubscribe|desinscription)/;
  const score = (e: string) => {
    const [local, host] = e.split("@");
    let s = 0;
    if (host === root || host.endsWith(`.${root}`)) s += 3;
    else if (/^(gmail|outlook|hotmail|yahoo|orange|free|sfr|laposte|wanadoo|icloud|protonmail)\./.test(host)) s += 1;
    else s -= 1;
    if (good.test(local)) s += 2;
    if (kind === "source" && /^(publicite|pub|ads|annonce|annonceurs|partenariat|partenaires?|partners?|sponsor)\b/.test(local)) s += 2;
    if (bad.test(local)) s -= 4;
    if (/^[a-z]+[._-][a-z]+$/.test(local)) s += 1; // prénom.nom : personne identifiée
    return s;
  };
  return [...emails].sort((a, b) => score(b) - score(a));
}

/** Pages à analyser après l'accueil : publicité (sources), contact, mentions légales, à propos. */
export function pickPages(
  domain: string,
  links: { url: string; text: string }[],
  kind: EnrichKind,
  max: number,
  /** L'accueil donne déjà un email : les mentions légales (société, SIREN, directeur) passent avant la page contact. */
  homeHasEmail = false,
): { url: string; kind: PageKind }[] {
  const root = domain.replace(/^www\./, "");
  const found = new Map<PageKind, string>();
  for (const l of links) {
    let abs: URL;
    try { abs = new URL(l.url, `https://${root}/`); } catch { continue; }
    const h = abs.hostname.toLowerCase().replace(/^www\./, "");
    if (h !== root && !h.endsWith(`.${root}`)) continue;
    if (!/^https?:$/.test(abs.protocol) || /\.(pdf|jpe?g|png|zip)$/i.test(abs.pathname)) continue;
    const hay = `${abs.pathname} ${l.text}`.toLowerCase();
    for (const [k, re] of PAGE_PATTERNS) {
      if (!found.has(k) && re.test(hay)) { found.set(k, abs.href.split("#")[0]); break; }
    }
  }
  const order: PageKind[] = kind === "source" ? ["publicite", "contact", "mentions", "apropos"] : ["contact", "mentions", "apropos", "publicite"];
  if (homeHasEmail) order.splice(order.indexOf("mentions"), 1), order.splice(order.indexOf("contact"), 0, "mentions");
  return order.filter((k) => found.has(k)).slice(0, max).map((k) => ({ kind: k, url: found.get(k)! }));
}

/** Contenu utile d'une réponse content_parsing (items[0]). */
export function readPage(item: any): { texts: string[]; links: { url: string; text: string }[]; emails: string[]; phones: string[] } {
  const w = walkContent(item?.page_content ?? {});
  const md = typeof item?.page_as_markdown === "string" ? item.page_as_markdown : "";
  const links = [...w.links, ...markdownLinks(md)];
  const texts = [...w.texts, md];
  const c = item?.page_content?.contacts ?? {};
  const emails = [
    ...(Array.isArray(c.emails) ? c.emails.map(String) : []),
    ...links.filter((l) => /^mailto:/i.test(l.url)).map((l) => decodeURIComponent(l.url.replace(/^mailto:/i, "").split("?")[0])),
    ...extractEmails(texts.join("\n")),
  ];
  const phones = [
    ...(Array.isArray(c.telephones) ? c.telephones.map(String) : []),
    ...links.filter((l) => /^tel:/i.test(l.url)).map((l) => l.url.replace(/^tel:/i, "")),
  ];
  return { texts, links, emails: extractEmails(emails.join(" ")), phones: extractPhones(`${phones.join(" \n ")}\n${texts.join("\n")}`) };
}

/** Assemble les pages lues d'un domaine. */
export function buildContacts(domain: string, kind: EnrichKind, pages: PageRead[], at: string): ContactInfo {
  const emails = new Set<string>(), phones = new Set<string>(), socials = new Set<string>();
  const legal: { siren?: string; director?: string; company?: string } = {};
  for (const p of pages) {
    if (!p.item) continue;
    const r = readPage(p.item);
    r.emails.forEach((e) => emails.add(e));
    r.phones.forEach((x) => phones.add(x));
    for (const l of r.links) if (SOCIAL.test(l.url) && !SOCIAL_SKIP.test(l.url)) socials.add(l.url.split("?")[0].replace(/\/$/, ""));
    if (p.kind === "mentions" || p.kind === "accueil" || p.kind === "apropos") {
      const f = legalFacts(r.texts.join("\n"));
      // La page de mentions légales fait foi.
      for (const k of ["siren", "director", "company"] as const) if (f[k] && (!legal[k] || p.kind === "mentions")) legal[k] = f[k];
    }
  }
  const ranked = rankEmails([...emails], domain, kind);
  const urlOf = (k: PageKind) => pages.find((p) => p.kind === k && p.item)?.url;
  return {
    at,
    pages: pages.map((p) => ({ url: p.url, kind: p.kind, ok: Boolean(p.item), error: p.error, via: p.via })),
    emails: ranked,
    bestEmail: ranked[0],
    phones: [...phones],
    contactUrl: urlOf("contact"),
    legalUrl: urlOf("mentions"),
    adsUrl: urlOf("publicite"),
    socials: [...socials].slice(0, 8),
    ...legal,
  };
}
