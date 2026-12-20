// Lecture directe (gratuite) d'une page web depuis le serveur de la console.
// Le HTML est réduit à du texte où les liens sont écrits [texte](url) : le même format que
// `page_as_markdown` de DataForSEO, pour réutiliser l'extraction de lib/enrich.ts.
import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const PAGE_TIMEOUT_MS = 12_000;
const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 5;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export class PageError extends Error {
  constructor(message: string, readonly code: "invalid" | "blocked" | "http" | "network" | "notHtml" | "challenge", readonly status?: number) {
    super(message);
  }
}

/** Adresses privées, locales ou réservées : jamais appelées (protection SSRF). */
function privateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::" || v === "::1") return true;
    if (v.startsWith("::ffff:")) return privateIp(v.slice(7));
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v);
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

async function checkUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw); } catch { throw new PageError("URL invalide", "invalid"); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new PageError("Seuls http et https sont lus", "invalid");
  if (u.username || u.password) throw new PageError("URL avec identifiants refusée", "invalid");
  if (u.port && !["80", "443"].includes(u.port)) throw new PageError("Port non standard refusé", "invalid");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (!host.includes(".") || /\.(local|localhost|internal|lan)$/i.test(host)) throw new PageError("Hôte interne refusé", "invalid");
  const ips = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => {
    throw new PageError("Domaine introuvable (DNS)", "network");
  });
  if (!ips.length || ips.some((x) => privateIp(x.address))) throw new PageError("Adresse interne refusée", "invalid");
  return u;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", acirc: "â", ccedil: "ç", ocirc: "ô", ucirc: "û", ugrave: "ù", icirc: "î", iuml: "ï", euml: "ë", rsquo: "’", lsquo: "‘", laquo: "«", raquo: "»", hellip: "…", ndash: "–", mdash: "—", copy: "©", reg: "®", commat: "@", period: "." };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    const v = ENTITIES[e] ?? ENTITIES[e.toLowerCase()];
    if (v === undefined) return m;
    return e[0] !== e[0].toLowerCase() ? v.toUpperCase() : v; // &Eacute; -> É
  });
}

/** HTML -> texte, liens écrits [texte](url absolue). */
export function htmlToText(html: string, base: string): string {
  const abs = (href: string) => {
    const h = decodeEntities(href.trim());
    if (/^(mailto|tel):/i.test(h)) return h.replace(/\s/g, "");
    try { return new URL(h, base).href; } catch { return ""; }
  };
  let s = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, (m, tag: string) =>
      // Les données structurées (JSON-LD) contiennent souvent email, téléphone, raison sociale.
      tag.toLowerCase() === "script" && /application\/ld\+json/i.test(m) ? ` ${m.replace(/<[^>]+>/g, " ")} ` : " ");
  s = s.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs: string, inner: string) => {
    const href = /\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const url = href ? abs(href[2] ?? href[3] ?? href[4] ?? "") : "";
    const text = inner.replace(/<[^>]+>/g, " ").replace(/[\s\[\]]+/g, " ").trim().slice(0, 200);
    return url ? ` [${text}](${url.replace(/[()\s]/g, encodeURIComponent)}) ` : ` ${text} `;
  });
  s = s
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/footer|\/header)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(s).replace(/[ \t\r\f\v]+/g, " ").replace(/\s*\n\s*/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

async function readBody(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  reader.cancel().catch(() => {});
  const buf = new Uint8Array(Math.min(size, MAX_BYTES));
  let o = 0;
  for (const c of chunks) { const part = c.subarray(0, buf.length - o); buf.set(part, o); o += part.length; if (o >= buf.length) break; }
  const charset = /charset=([\w-]+)/i.exec(res.headers.get("content-type") ?? "")?.[1] ?? "utf-8";
  let text: string;
  try { text = new TextDecoder(charset).decode(buf); } catch { text = new TextDecoder().decode(buf); }
  // Jeu de caractères déclaré seulement dans la page (fréquent : iso-8859-1 sur les vieux sites).
  const meta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(text.slice(0, 4000))?.[1];
  if (meta && meta.toLowerCase() !== charset.toLowerCase()) {
    try { text = new TextDecoder(meta).decode(buf); } catch { /* garde le décodage utf-8 */ }
  }
  return text;
}

export interface FetchedPage { url: string; status: number; text: string; title?: string }

/** Lit une page : redirections suivies (et revérifiées), corps limité à 2 Mo, 12 s maximum. */
export async function fetchPage(raw: string): Promise<FetchedPage> {
  let url = (await checkUrl(raw)).href;
  const signal = AbortSignal.timeout(PAGE_TIMEOUT_MS);
  for (let hop = 0; ; hop++) {
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal,
        headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.5" },
      });
    } catch (e) {
      const m = (e as Error).name === "TimeoutError" ? "délai dépassé" : (e as Error).message;
      throw new PageError(`Connexion impossible (${m})`, "network");
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      if (hop >= MAX_REDIRECTS) throw new PageError("Trop de redirections", "network");
      url = (await checkUrl(new URL(res.headers.get("location")!, url).href)).href;
      res.body?.cancel().catch(() => {});
      continue;
    }
    const type = res.headers.get("content-type") ?? "";
    if (type && !/html|xml|text\/plain/i.test(type)) {
      res.body?.cancel().catch(() => {});
      throw new PageError(`Pas une page HTML (${type.split(";")[0]})`, "notHtml", res.status);
    }
    const html = await readBody(res);
    // Pages de vérification anti-robots (Cloudflare, DataDome, Sucuri…).
    if (res.headers.get("cf-mitigated") || /cf-chl-|challenge-platform|Just a moment\.\.\.|captcha-delivery|sucuri_cloudproxy|Attention Required!/i.test(html.slice(0, 20000))) {
      throw new PageError("Site protégé contre les robots", "challenge", res.status);
    }
    if (res.status >= 400) throw new PageError(`HTTP ${res.status}`, res.status === 403 || res.status === 429 ? "blocked" : "http", res.status);
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
    return { url, status: res.status, text: htmlToText(html, url), title: title ? decodeEntities(title).trim().slice(0, 200) : undefined };
  }
}
