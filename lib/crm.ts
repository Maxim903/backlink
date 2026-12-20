// CRM de l'intermédiation : prospects (sources = vendeurs, cibles = acheteurs), pipeline,
// historique des actions, relances, offres des sources, commandes, modèles d'email.
// Un seul document pour toute l'activité (tous projets confondus), sauvegardé dans le bucket.

import type { AiEffort, AnalysisResult, SkillId } from "./ai/models";

export type ProspectKind = "source" | "cible";

export type Stage =
  | "a_contacter"
  | "contacte"
  | "relance"
  | "negociation"
  | "gagne"
  | "perdu"
  | "ne_plus_contacter";

export const STAGES: { id: Stage; label: string; open: boolean }[] = [
  { id: "a_contacter", label: "À contacter", open: true },
  { id: "contacte", label: "Contacté", open: true },
  { id: "relance", label: "Relancé", open: true },
  { id: "negociation", label: "En négociation", open: true },
  { id: "gagne", label: "Gagné", open: false },
  { id: "perdu", label: "Perdu", open: false },
  { id: "ne_plus_contacter", label: "Ne plus contacter", open: false },
];
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.id, s.label])) as Record<Stage, string>;
export const isOpen = (s: Stage) => STAGES.find((x) => x.id === s)?.open ?? false;

export const KIND_LABEL: Record<ProspectKind, string> = { source: "Source (vendeur)", cible: "Cible (acheteur)" };

export interface Prospect {
  id: string;
  domain: string;
  kind: ProspectKind;
  stage: Stage;
  contactName?: string;
  email?: string;
  phone?: string;
  contactUrl?: string;
  notes?: string;
  niche?: string;
  runId?: string;
  /** Source : cibles pour lesquelles elle est une opportunité. Cible : meilleures sources. */
  related?: string[];
  rank?: number | null;
  spamScore?: number | null;
  traffic?: number | null;
  format?: string;
  createdAt: string;
  updatedAt: string;
  lastContactAt?: string;
  nextActionAt?: string;
  nextActionNote?: string;
  // Enrichissement (étape 6) : WHOIS et pages du site.
  company?: string;
  siren?: string;
  /** Directeur de la publication (mentions légales). */
  director?: string;
  emailsFound?: string[];
  phonesFound?: string[];
  socials?: string[];
  legalUrl?: string;
  adsUrl?: string;
  domainCreatedAt?: string;
  domainExpiresAt?: string;
  registrar?: string;
  referringDomains?: number | null;
  enrichedAt?: string;
  /** Dernière analyse de l'agent IA (arguments commerciaux). */
  analysis?: { at: string; model: string; costUsd?: number | null; result: AnalysisResult };
}

export type ActivityType = "email" | "appel" | "reponse" | "note" | "etape" | "commande";

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  email: "Email envoyé",
  appel: "Appel",
  reponse: "Réponse reçue",
  note: "Note",
  etape: "Changement d'étape",
  commande: "Commande",
};

export interface Activity {
  id: string;
  prospectId: string;
  at: string;
  type: ActivityType;
  subject?: string;
  body?: string;
  /** Email : envoyé, ou échec avec message. */
  status?: "ok" | "erreur";
  error?: string;
  to?: string;
  /** Email : origine du texte, pour mesurer les réponses par modèle, skill et objet. */
  templateId?: string;
  ai?: { skill: SkillId; model: string; approach?: string };
}

export type OfferType = "article" | "insertion" | "annuaire" | "autre";
export const OFFER_LABEL: Record<OfferType, string> = {
  article: "Article sponsorisé",
  insertion: "Insertion de lien",
  annuaire: "Annuaire / fiche",
  autre: "Autre",
};

/** Tarif d'une source (ce qu'elle facture). */
export interface Offer {
  id: string;
  sourceDomain: string;
  type: OfferType;
  price: number;
  dofollow: boolean;
  notes?: string;
  updatedAt: string;
}

export type OrderStatus = "devis" | "commande" | "redaction" | "publie" | "facture" | "paye" | "annule";
export const ORDER_STATUSES: { id: OrderStatus; label: string }[] = [
  { id: "devis", label: "Devis" },
  { id: "commande", label: "Commandé" },
  { id: "redaction", label: "En rédaction" },
  { id: "publie", label: "Publié" },
  { id: "facture", label: "Facturé" },
  { id: "paye", label: "Payé" },
  { id: "annule", label: "Annulé" },
];
export const ORDER_LABEL = Object.fromEntries(ORDER_STATUSES.map((s) => [s.id, s.label])) as Record<OrderStatus, string>;
/** Statuts qui comptent dans le chiffre d'affaires réalisé. */
export const REALIZED: OrderStatus[] = ["publie", "facture", "paye"];

/** Une vente : un lien de la source vers la cible. */
export interface Order {
  id: string;
  targetDomain: string;
  sourceDomain: string;
  type: OfferType;
  /** Prix payé à la source. */
  buyPrice: number;
  /** Prix facturé à la cible. */
  sellPrice: number;
  status: OrderStatus;
  anchor?: string;
  targetUrl?: string;
  publishedUrl?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  paidAt?: string;
}

export interface Template {
  id: string;
  name: string;
  kind: ProspectKind | "tous";
  subject: string;
  body: string;
}

export interface CrmSettings {
  fromName: string;
  signature: string;
  /** Mention de désinscription ajoutée en bas de chaque email. */
  optOut: string;
  followUpDays: number;
  /** « fournisseur:identifiant », ex. gemini:gemini-3.1-pro-preview. */
  aiModel?: string;
  aiEffort?: AiEffort;
}

export interface CrmData {
  version: 1;
  prospects: Prospect[];
  activities: Activity[];
  offers: Offer[];
  orders: Order[];
  templates: Template[];
  settings: CrmSettings;
  /** Dépense cumulée de l'agent IA. */
  aiUsage?: { calls: number; costUsd: number };
  updatedAt: string;
}

export const DEFAULT_TEMPLATES: Template[] = [
  {
    id: "tpl-source-1",
    name: "Source · premier contact",
    kind: "source",
    subject: "Partenariat éditorial sur {{domaine}}",
    body:
      "Bonjour{{ contact}},\n\n" +
      "Je travaille avec des sites de la thématique {{niche}} et j'ai remarqué que {{domaine}} publie régulièrement des contenus sur ce sujet.\n\n" +
      "Acceptez-vous les articles sponsorisés ou l'ajout de liens dans des articles existants ? Si oui, pourriez-vous m'indiquer vos tarifs et conditions (dofollow, mention sponsorisée, délais) ?\n\n" +
      "Je peux fournir des contenus rédigés, de qualité et adaptés à votre ligne éditoriale.\n\n" +
      "{{signature}}",
  },
  {
    id: "tpl-source-relance",
    name: "Source · relance",
    kind: "source",
    subject: "Re: Partenariat éditorial sur {{domaine}}",
    body:
      "Bonjour{{ contact}},\n\n" +
      "Je me permets de revenir vers vous au sujet d'un partenariat éditorial sur {{domaine}}. Seriez-vous ouvert à la publication d'articles sponsorisés ?\n\n" +
      "{{signature}}",
  },
  {
    id: "tpl-cible-1",
    name: "Cible · premier contact",
    kind: "cible",
    subject: "Des liens pour {{domaine}} sur des sites de votre thématique",
    body:
      "Bonjour{{ contact}},\n\n" +
      "En analysant les liens des sites de votre secteur, j'ai identifié plusieurs sites qui font des liens vers vos concurrents, mais pas encore vers {{domaine}}, par exemple : {{liés}}.\n\n" +
      "J'accompagne des entreprises pour obtenir ce type de liens (articles sponsorisés sur des sites thématiques), ce qui améliore leur visibilité sur Google.\n\n" +
      "Seriez-vous disponible pour un échange de 15 minutes cette semaine ?\n\n" +
      "{{signature}}",
  },
  {
    id: "tpl-cible-relance",
    name: "Cible · relance",
    kind: "cible",
    subject: "Re: Des liens pour {{domaine}}",
    body:
      "Bonjour{{ contact}},\n\n" +
      "Je reviens vers vous concernant les sites qui font des liens vers vos concurrents mais pas vers {{domaine}}. Je peux vous envoyer la liste détaillée si cela vous intéresse.\n\n" +
      "{{signature}}",
  },
];

export const emptyCrm = (): CrmData => ({
  version: 1,
  prospects: [],
  activities: [],
  offers: [],
  orders: [],
  templates: DEFAULT_TEMPLATES,
  settings: {
    fromName: "",
    signature: "Cordialement,\n",
    optOut: "Si vous ne souhaitez plus recevoir de message de ma part, répondez simplement « STOP ».",
    followUpDays: 5,
  },
  updatedAt: new Date().toISOString(),
});

export const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString();

export const today = () => new Date().toISOString().slice(0, 10);

/** Remplit un modèle : {{domaine}}, {{contact}} (« {{ contact}} » ajoute une espace devant si connu), {{niche}}, {{liés}}, {{signature}}. */
export function renderTemplate(text: string, p: Prospect, settings: CrmSettings): string {
  const vars: Record<string, string> = {
    domaine: p.domain,
    contact: p.contactName ?? "",
    niche: p.niche || "votre thématique",
    "liés": (p.related ?? []).slice(0, 3).join(", ") || "plusieurs sites de votre secteur",
    lies: (p.related ?? []).slice(0, 3).join(", ") || "plusieurs sites de votre secteur",
    signature: settings.signature.trim() + (settings.fromName ? `\n${settings.fromName}` : ""),
  };
  return text.replace(/\{\{(\s?)([a-zéè]+)\}\}/gi, (_, space: string, key: string) => {
    const v = vars[key.toLowerCase()] ?? "";
    return v ? space + v : "";
  });
}

/** Étape après l'envoi d'un email. */
export function stageAfterEmail(s: Stage): Stage {
  if (s === "a_contacter") return "contacte";
  if (s === "contacte" || s === "relance") return "relance";
  return s;
}

export const margin = (o: Order) => o.sellPrice - o.buyPrice;

// ---------------------------------------------------------------------------
// Statistiques du tableau de bord

export interface CrmStats {
  byStage: Record<ProspectKind, Record<Stage, number>>;
  contacted: number;
  replied: number;
  emails30: number;
  overdue: number;
  dueToday: number;
  ordersOpen: number;
  revenue: number;
  marginTotal: number;
  pipelineValue: number;
  months: { month: string; orders: number; revenue: number; margin: number; emails: number }[];
}

export function crmStats(d: CrmData, now = new Date()): CrmStats {
  const byStage = {
    source: Object.fromEntries(STAGES.map((s) => [s.id, 0])) as Record<Stage, number>,
    cible: Object.fromEntries(STAGES.map((s) => [s.id, 0])) as Record<Stage, number>,
  };
  for (const p of d.prospects) byStage[p.kind][p.stage]++;

  const contactedIds = new Set(d.activities.filter((a) => a.type === "email" && a.status !== "erreur").map((a) => a.prospectId));
  const repliedIds = new Set(d.activities.filter((a) => a.type === "reponse").map((a) => a.prospectId));
  const since30 = now.getTime() - 30 * 86_400_000;
  const day = now.toISOString().slice(0, 10);

  const open = d.prospects.filter((p) => isOpen(p.stage) && p.nextActionAt);
  const realized = d.orders.filter((o) => REALIZED.includes(o.status));

  const months: CrmStats["months"] = [];
  for (let i = 5; i >= 0; i--) {
    const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`;
    const os = realized.filter((o) => (o.publishedAt ?? o.updatedAt).slice(0, 7) === key);
    months.push({
      month: key,
      orders: os.length,
      revenue: os.reduce((s, o) => s + o.sellPrice, 0),
      margin: os.reduce((s, o) => s + margin(o), 0),
      emails: d.activities.filter((a) => a.type === "email" && a.status !== "erreur" && a.at.slice(0, 7) === key).length,
    });
  }

  return {
    byStage,
    contacted: contactedIds.size,
    replied: [...repliedIds].filter((id) => contactedIds.has(id)).length,
    emails30: d.activities.filter((a) => a.type === "email" && a.status !== "erreur" && Date.parse(a.at) >= since30).length,
    overdue: open.filter((p) => p.nextActionAt!.slice(0, 10) < day).length,
    dueToday: open.filter((p) => p.nextActionAt!.slice(0, 10) === day).length,
    ordersOpen: d.orders.filter((o) => !REALIZED.includes(o.status) && o.status !== "annule").length,
    revenue: realized.reduce((s, o) => s + o.sellPrice, 0),
    marginTotal: realized.reduce((s, o) => s + margin(o), 0),
    pipelineValue: d.orders.filter((o) => ["devis", "commande", "redaction"].includes(o.status)).reduce((s, o) => s + o.sellPrice, 0),
    months,
  };
}

/** Ajoute ou met à jour des prospects (même domaine et même type = même prospect). */
export function upsertProspects(d: CrmData, incoming: Omit<Prospect, "id" | "stage" | "createdAt" | "updatedAt">[]): { data: CrmData; added: number; updated: number } {
  const now = new Date().toISOString();
  const byKey = new Map(d.prospects.map((p) => [`${p.kind}|${p.domain}`, p]));
  let added = 0, updated = 0;
  const prospects = [...d.prospects];
  for (const inc of incoming) {
    const key = `${inc.kind}|${inc.domain}`;
    const cur = byKey.get(key);
    if (cur) {
      const merged: Prospect = {
        ...cur,
        rank: inc.rank ?? cur.rank,
        spamScore: inc.spamScore ?? cur.spamScore,
        traffic: inc.traffic ?? cur.traffic,
        format: inc.format || cur.format,
        // Coordonnées : on complète sans écraser ce qui a été saisi à la main.
        email: cur.email || inc.email,
        phone: cur.phone || inc.phone,
        contactUrl: cur.contactUrl || inc.contactUrl,
        contactName: cur.contactName || inc.contactName,
        company: inc.company || cur.company,
        siren: inc.siren || cur.siren,
        director: inc.director || cur.director,
        emailsFound: inc.emailsFound ?? cur.emailsFound,
        phonesFound: inc.phonesFound ?? cur.phonesFound,
        socials: inc.socials ?? cur.socials,
        legalUrl: inc.legalUrl || cur.legalUrl,
        adsUrl: inc.adsUrl || cur.adsUrl,
        domainCreatedAt: inc.domainCreatedAt || cur.domainCreatedAt,
        domainExpiresAt: inc.domainExpiresAt || cur.domainExpiresAt,
        registrar: inc.registrar || cur.registrar,
        referringDomains: inc.referringDomains ?? cur.referringDomains,
        enrichedAt: inc.enrichedAt || cur.enrichedAt,
        niche: cur.niche || inc.niche,
        runId: cur.runId || inc.runId,
        related: [...new Set([...(cur.related ?? []), ...(inc.related ?? [])])],
        updatedAt: now,
      };
      prospects[prospects.indexOf(cur)] = merged;
      byKey.set(key, merged);
      updated++;
    } else {
      const p: Prospect = { ...inc, id: uid("p"), stage: "a_contacter", createdAt: now, updatedAt: now };
      prospects.push(p);
      byKey.set(key, p);
      added++;
    }
  }
  return { data: { ...d, prospects, updatedAt: now }, added, updated };
}

// ---------------------------------------------------------------------------
// Métriques par prospect et performance des emails

const sentEmails = (acts: Activity[]) => acts.filter((a) => a.type === "email" && a.status !== "erreur");

export interface ProspectMetrics {
  emails: number;
  relances: number;
  replies: number;
  firstContactAt?: string;
  lastEmailAt?: string;
  lastReplyAt?: string;
  daysSinceContact: number | null;
  /** Délai de la première réponse après le premier email, en jours. */
  replyDelayDays: number | null;
  waitingReply: boolean;
  orders: number;
  revenue: number;
  margin: number;
}

export function prospectMetrics(d: CrmData, p: Prospect, now = Date.now()): ProspectMetrics {
  const acts = d.activities.filter((a) => a.prospectId === p.id).sort((a, b) => a.at.localeCompare(b.at));
  const emails = sentEmails(acts);
  const replies = acts.filter((a) => a.type === "reponse");
  const firstReply = emails[0] ? replies.find((r) => r.at > emails[0].at) : undefined;
  const lastTouch = [...emails, ...acts.filter((a) => a.type === "appel")].map((a) => a.at).sort().pop() ?? p.lastContactAt;
  const orders = d.orders.filter((o) => (p.kind === "source" ? o.sourceDomain : o.targetDomain) === p.domain && o.status !== "annule");
  const realized = orders.filter((o) => REALIZED.includes(o.status));
  const lastEmail = emails[emails.length - 1];
  return {
    emails: emails.length,
    relances: Math.max(0, emails.length - 1),
    replies: replies.length,
    firstContactAt: emails[0]?.at,
    lastEmailAt: lastEmail?.at,
    lastReplyAt: replies[replies.length - 1]?.at,
    daysSinceContact: lastTouch ? Math.floor((now - Date.parse(lastTouch)) / 86_400_000) : null,
    replyDelayDays: firstReply ? Math.round((Date.parse(firstReply.at) - Date.parse(emails[0].at)) / 86_400_000) : null,
    waitingReply: Boolean(lastEmail) && !replies.some((r) => r.at > lastEmail.at),
    orders: orders.length,
    revenue: realized.reduce((s, o) => s + o.sellPrice, 0),
    margin: realized.reduce((s, o) => s + margin(o), 0),
  };
}

/** Un email est « répondu » si une réponse du prospect arrive après lui et avant l'email suivant. */
export function repliedEmailIds(d: CrmData): Set<string> {
  const out = new Set<string>();
  const byProspect = new Map<string, Activity[]>();
  for (const a of d.activities) {
    if ((a.type === "email" && a.status !== "erreur") || a.type === "reponse") {
      const l = byProspect.get(a.prospectId) ?? [];
      l.push(a);
      byProspect.set(a.prospectId, l);
    }
  }
  for (const list of byProspect.values()) {
    list.sort((a, b) => a.at.localeCompare(b.at));
    let last: Activity | null = null;
    for (const a of list) {
      if (a.type === "email") last = a;
      else if (last) { out.add(last.id); last = null; }
    }
  }
  return out;
}

export interface PerfRow { key: string; label: string; sent: number; replied: number; rate: number | null }

/** Taux de réponse des emails envoyés, regroupés par origine (modèle d'email ou skill + modèle IA) et par approche d'objet. */
export function emailPerformance(d: CrmData, labelOf: (a: Activity) => { key: string; label: string }): PerfRow[] {
  const replied = repliedEmailIds(d);
  const m = new Map<string, PerfRow>();
  for (const a of sentEmails(d.activities)) {
    const { key, label } = labelOf(a);
    const r = m.get(key) ?? { key, label, sent: 0, replied: 0, rate: null };
    r.sent++;
    if (replied.has(a.id)) r.replied++;
    r.rate = r.replied / r.sent;
    m.set(key, r);
  }
  return [...m.values()].sort((a, b) => b.sent - a.sent);
}

// ---------------------------------------------------------------------------
// Rangement par projet : réglages et modèles communs, données commerciales par projet.

/** Réglages et modèles d'emails, communs à tous les projets. */
export interface CrmShared {
  version: 1;
  templates: Template[];
  settings: CrmSettings;
  updatedAt: string;
}

/** Données commerciales d'un projet (run_id). */
export interface CrmProject {
  version: 1;
  runId: string;
  prospects: Prospect[];
  activities: Activity[];
  offers: Offer[];
  orders: Order[];
  aiUsage?: { calls: number; costUsd: number };
  updatedAt: string;
}

export const emptyShared = (): CrmShared => {
  const e = emptyCrm();
  return { version: 1, templates: e.templates, settings: e.settings, updatedAt: "" };
};

export const emptyProjectCrm = (runId: string): CrmProject => ({
  version: 1, runId, prospects: [], activities: [], offers: [], orders: [], updatedAt: "",
});

export function sharedOf(d: CrmData): CrmShared {
  return { version: 1, templates: d.templates, settings: d.settings, updatedAt: d.updatedAt };
}

export function projectOf(d: CrmData, runId: string): CrmProject {
  return { version: 1, runId, prospects: d.prospects, activities: d.activities, offers: d.offers, orders: d.orders, aiUsage: d.aiUsage, updatedAt: d.updatedAt };
}

export function mergeCrm(s: CrmShared, p: CrmProject): CrmData {
  return {
    version: 1, prospects: p.prospects, activities: p.activities, offers: p.offers, orders: p.orders, aiUsage: p.aiUsage,
    templates: s.templates, settings: s.settings,
    updatedAt: s.updatedAt > p.updatedAt ? s.updatedAt : p.updatedAt,
  };
}

/**
 * Ancien CRM unique -> un CRM par projet. Chaque prospect va dans le projet de collecte d'où il vient
 * (run_id) ; ceux ajoutés à la main vont dans `fallbackRunId`. L'historique suit son prospect ; tarifs et commandes suivent le domaine.
 */
export function splitLegacy(d: CrmData, fallbackRunId: string): { shared: CrmShared; projects: CrmProject[] } {
  const now = d.updatedAt || new Date().toISOString();
  const runOf = new Map<string, string>();
  for (const p of d.prospects) runOf.set(p.id, p.runId || fallbackRunId);
  const byRun = new Map<string, CrmProject>();
  const get = (runId: string) => {
    let c = byRun.get(runId);
    if (!c) { c = { ...emptyProjectCrm(runId), updatedAt: now }; byRun.set(runId, c); }
    return c;
  };
  for (const p of d.prospects) get(runOf.get(p.id)!).prospects.push(p);
  for (const a of d.activities) get(runOf.get(a.prospectId) ?? fallbackRunId).activities.push(a);
  // Tarifs et commandes : rattachés au projet du prospect qui porte le même domaine (source, sinon cible).
  const runOfDomain = (domain: string, kind: ProspectKind) =>
    d.prospects.find((p) => p.domain === domain && p.kind === kind)?.runId ?? d.prospects.find((p) => p.domain === domain)?.runId;
  for (const o of d.offers) get(runOfDomain(o.sourceDomain, "source") || fallbackRunId).offers.push(o);
  for (const o of d.orders) get(runOfDomain(o.sourceDomain, "source") || runOfDomain(o.targetDomain, "cible") || fallbackRunId).orders.push(o);
  // La dépense IA passée reste attribuée au projet ouvert.
  if (d.aiUsage) get(fallbackRunId).aiUsage = d.aiUsage;
  return { shared: { ...sharedOf(d), updatedAt: now }, projects: [...byRun.values()] };
}
