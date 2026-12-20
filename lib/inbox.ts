// Demandes de commande reçues depuis la vitrine (formulaire « Order »).
// Communes à toute l'activité (pas rangées par projet) : crm/inbox.json.gz dans le bucket.
// Parcours : demande → devis + lien de paiement Stripe → payée (webhook Stripe) → en cours → publiée.

export type RequestStatus = "nouvelle" | "devis_envoye" | "payee" | "en_cours" | "publiee" | "annulee";

export const REQUEST_STATUSES: { id: RequestStatus; label: string }[] = [
  { id: "nouvelle", label: "Nouvelle" },
  { id: "devis_envoye", label: "Devis envoyé" },
  { id: "payee", label: "Payée" },
  { id: "en_cours", label: "En cours" },
  { id: "publiee", label: "Publiée" },
  { id: "annulee", label: "Annulée" },
];
export const REQUEST_LABEL = Object.fromEntries(REQUEST_STATUSES.map((s) => [s.id, s.label])) as Record<RequestStatus, string>;

/** Formats proposés sur la vitrine (identifiants de vitrine/data/site.ts). */
export const SITE_FORMATS: Record<string, string> = {
  "link-insertion": "Editorial update (insertion dans un article existant)",
  "guest-post": "Guest post (article invité)",
  "sponsored-post": "Sponsored article (article sponsorisé)",
};

export interface Quote {
  /** Montant total en centimes de dollar US. */
  amountCents: number;
  currency: "usd";
  description: string;
  createdAt: string;
  /** Lien de paiement Stripe (Payment Link). */
  linkId?: string;
  url?: string;
  sentAt?: string;
}

export interface SiteRequest {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: RequestStatus;
  // Saisi par le client sur la vitrine.
  name: string;
  email: string;
  company?: string;
  website: string;
  targetUrls?: string;
  niche: string;
  formats: string[];
  quantity: number;
  budget?: string;
  market?: string;
  anchors?: string;
  message?: string;
  // Suivi.
  quote?: Quote;
  paidAt?: string;
  /** Montant réellement encaissé (centimes), d'après Stripe. */
  paidCents?: number;
  paymentRef?: string;
  notes?: string;
}

export interface Inbox {
  version: 1;
  requests: SiteRequest[];
  updatedAt: string;
}

export const emptyInbox = (): Inbox => ({ version: 1, requests: [], updatedAt: new Date().toISOString() });

export const usd = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Contrôle et nettoie la demande reçue ; renvoie un message d'erreur en anglais (affiché sur la vitrine). */
export function parseRequest(b: Record<string, unknown>): { ok: true; value: Omit<SiteRequest, "id" | "createdAt" | "updatedAt" | "status"> } | { ok: false; error: string } {
  const name = str(b.name, 120);
  const email = str(b.email, 200).toLowerCase();
  const website = str(b.website, 300);
  const niche = str(b.niche, 120);
  const formats = Array.isArray(b.formats) ? b.formats.filter((f): f is string => typeof f === "string" && f in SITE_FORMATS) : [];
  const quantity = Math.round(Number(b.quantity));
  if (!name) return { ok: false, error: "Please enter your name." };
  if (!EMAIL.test(email)) return { ok: false, error: "Please enter a valid email address." };
  if (!/^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(website)) return { ok: false, error: "Please enter your website address." };
  if (!niche) return { ok: false, error: "Please choose a niche." };
  if (!formats.length) return { ok: false, error: "Please choose at least one format." };
  if (!(quantity >= 1 && quantity <= 100)) return { ok: false, error: "The number of placements must be between 1 and 100." };
  return {
    ok: true,
    value: {
      name, email, website, niche, formats, quantity,
      company: str(b.company, 160) || undefined,
      targetUrls: str(b.targetUrls, 2000) || undefined,
      budget: str(b.budget, 60) || undefined,
      market: str(b.market, 160) || undefined,
      anchors: str(b.anchors, 2000) || undefined,
      message: str(b.message, 4000) || undefined,
    },
  };
}

export function requestSummary(r: SiteRequest) {
  return [
    `Name: ${r.name}`,
    `Email: ${r.email}`,
    r.company && `Company: ${r.company}`,
    `Website: ${r.website}`,
    r.targetUrls && `Pages to promote:\n${r.targetUrls}`,
    `Niche: ${r.niche}`,
    `Formats: ${r.formats.map((f) => SITE_FORMATS[f] ?? f).join(", ")}`,
    `Number of placements: ${r.quantity}`,
    r.budget && `Budget: ${r.budget}`,
    r.market && `Target market / language: ${r.market}`,
    r.anchors && `Anchor texts / keywords:\n${r.anchors}`,
    r.message && `Message:\n${r.message}`,
  ].filter(Boolean).join("\n");
}

