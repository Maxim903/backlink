// Dossier de données d'un prospect, envoyé à l'agent IA : tout ce que la console sait de lui
// (projet de collecte d'où il vient + CRM). Construit dans le navigateur, sans appel payant.

import type { State } from "@/components/store";
import { sortPairs } from "@/lib/pairs";
import { FORMAT_LABEL, sourceFormats } from "@/lib/linkFormat";
import { KIND_LABEL, OFFER_LABEL, ORDER_LABEL, STAGE_LABEL, margin, prospectMetrics, type CrmData, type Prospect } from "@/lib/crm";
import { marketLabel } from "@/lib/markets";
import type { SkillId } from "./models";

const r0 = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : undefined);
const clip = (s: string | undefined, n: number) => (s && s.length > n ? `${s.slice(0, n)}…` : s);

function referringCount(s: State, domain: string): number | undefined {
  const b = s.backlinks[domain];
  return r0(b?.summary?.referring_domains) ?? (b?.referring?.length || undefined);
}

function siteMetrics(s: State, domain: string) {
  const c = s.competitors.find((x) => x.domain === domain);
  const out: Record<string, unknown> = {};
  if (c) {
    out.mots_cles_de_la_niche_positionnes = c.keywordsCount;
    out.position_moyenne_niche = c.avgPosition != null ? Math.round(c.avgPosition * 10) / 10 : undefined;
    out.trafic_estime_niche = r0(c.etv);
    out.trafic = r0(c.totalEtv);
    out.mots_cles_total = r0(c.totalKeywords);
    out.rank = c.rank ?? undefined;
  }
  const sum = s.backlinks[domain]?.summary;
  if (sum) {
    out.rank ??= r0(sum.rank);
    out.domaines_referents = r0(sum.referring_domains);
    out.backlinks = r0(sum.backlinks);
    out.spam_score = r0(sum.backlinks_spam_score);
  }
  return out;
}

/** Contexte de la niche : marché, mots-clés principaux, sites leaders. */
function nicheContext(s: State) {
  return {
    niche: s.niche || undefined,
    marche: marketLabel(s.locationCode, s.languageCode),
    mots_cles_principaux: [...s.keywords]
      .filter((k) => !s.kwRemoved.includes(k.keyword))
      .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
      .slice(0, 12)
      .map((k) => ({ mot_cle: k.keyword, volume_mensuel: k.volume ?? undefined, cpc: k.cpc ?? undefined })),
    sites_leaders: [...s.competitors]
      .sort((a, b) => b.etv - a.etv)
      .slice(0, 8)
      .map((c) => ({ domaine: c.domain, trafic_estime_niche: r0(c.etv), mots_cles: c.keywordsCount })),
  };
}

function cibleData(s: State, domain: string, d: CrmData) {
  const pairs = sortPairs(s.pairs.filter((p) => p.target === domain));
  const run = s.pairRuns[domain];
  const peers = run?.peers ?? [...new Set(pairs.flatMap((p) => p.peers))];
  const peerRef = peers.map((p) => referringCount(s, p)).filter((v): v is number => v != null);
  const formats = sourceFormats(s.backlinks);
  const offers = new Map(d.offers.map((o) => [o.sourceDomain, o]));
  return {
    concurrents: peers.slice(0, 12).map((p) => ({ domaine: p, ...siteMetrics(s, p) })),
    domaines_referents: referringCount(s, domain),
    domaines_referents_moyenne_concurrents: peerRef.length ? Math.round(peerRef.reduce((a, b) => a + b, 0) / peerRef.length) : undefined,
    couples: {
      total: pairs.length,
      sources_liees_a_3_concurrents_ou_plus: pairs.filter((p) => p.peersCount >= 3).length,
      methode: run?.method,
      calcule_le: run?.at?.slice(0, 10),
      liens_existants_non_verifies: run?.unverified || undefined,
      meilleures_sources: pairs.slice(0, 15).map((p) => ({
        source: p.source,
        lie_a: p.peers.slice(0, 5),
        nb_concurrents_lies: p.peersCount,
        rank: p.rank ?? undefined,
        spam_score: p.spamScore ?? undefined,
        trafic: r0(p.totalEtv),
        format_observe: formats.get(p.source) ? FORMAT_LABEL[formats.get(p.source)!.format] : undefined,
        tarif_connu: offers.get(p.source) ? `${offers.get(p.source)!.price} € (${OFFER_LABEL[offers.get(p.source)!.type]})` : undefined,
      })),
    },
  };
}

function sourceData(s: State, domain: string) {
  const pairs = s.pairs.filter((p) => p.source === domain);
  const f = sourceFormats(s.backlinks).get(domain);
  const linkedTo = new Set<string>();
  for (const [target, data] of Object.entries(s.backlinks)) {
    if ((data?.backlinks ?? []).some((b: any) => String(b.domain_from ?? "").replace(/^www\./, "") === domain)) linkedTo.add(target);
    if ((data?.referring ?? []).some((r: any) => String(r.domain ?? "").replace(/^www\./, "") === domain)) linkedTo.add(target);
  }
  for (const p of pairs) p.peers.forEach((x) => linkedTo.add(x));
  return {
    liens_vers_la_niche: [...linkedTo].slice(0, 15),
    format_des_liens: f
      ? {
          format_dominant: FORMAT_LABEL[f.format],
          repartition: Object.fromEntries(Object.entries(f.counts).map(([k, n]) => [FORMAT_LABEL[k as keyof typeof FORMAT_LABEL], n])),
          part_dofollow: f.dofollowShare != null ? `${Math.round(f.dofollowShare * 100)} %` : undefined,
          exemples_de_pages: f.examples,
          dernier_lien_vu: f.lastSeen?.slice(0, 10),
        }
      : undefined,
    cibles_possibles: [...new Set(pairs.map((p) => p.target))].length,
    ...siteMetrics(s, domain),
  };
}

/** Dossier complet. `project` = projet de collecte d'où vient le prospect (absent si supprimé ou ajouté à la main). */
export function buildDossier(p: Prospect, crm: CrmData, project: State | null, skill: SkillId, extra?: { reponse?: string }) {
  const m = prospectMetrics(crm, p);
  const acts = crm.activities.filter((a) => a.prospectId === p.id && a.type !== "etape").sort((a, b) => a.at.localeCompare(b.at));
  const offer = crm.offers.filter((o) => o.sourceDomain === p.domain);
  const orders = crm.orders.filter((o) => (p.kind === "source" ? o.sourceDomain : o.targetDomain) === p.domain);
  // Tarifs des sources connues : ordre de prix pour la négociation.
  const prices = crm.offers.map((o) => o.price).filter((x) => x > 0).sort((a, b) => a - b);
  const sales = crm.orders.filter((o) => o.status !== "annule" && o.sellPrice > 0);

  return {
    tache: skill,
    prospect: {
      domaine: p.domain,
      type: KIND_LABEL[p.kind],
      etape: STAGE_LABEL[p.stage],
      contact: p.contactName || undefined,
      niche: p.niche || project?.niche || undefined,
      lies: p.related?.length ? p.related : undefined,
      rank: p.rank ?? undefined,
      spam_score: p.spamScore ?? undefined,
      trafic: r0(p.traffic),
      format_observe: p.format,
      notes: clip(p.notes, 2000),
      societe: p.company,
      directeur_publication: p.director,
      domaine_cree_le: p.domainCreatedAt,
      domaines_referents: p.referringDomains ?? undefined,
      page_publicite: p.adsUrl,
      reseaux_sociaux: p.socials?.length ? p.socials : undefined,
    },
    donnees_collecte: project
      ? { ...nicheContext(project), ...(p.kind === "cible" ? cibleData(project, p.domain, crm) : sourceData(project, p.domain)), site: siteMetrics(project, p.domain) }
      : "Projet de collecte introuvable : seules les données du CRM sont disponibles.",
    engagement: {
      emails_envoyes: m.emails,
      relance_numero: skill === "relance" ? m.relances + 1 : undefined,
      reponses: m.replies,
      jours_depuis_dernier_contact: m.daysSinceContact ?? undefined,
      delai_premiere_reponse_jours: m.replyDelayDays ?? undefined,
    },
    historique: acts.slice(-12).map((a) => ({
      date: a.at.slice(0, 10),
      type: a.type,
      objet: a.subject,
      texte: clip(a.body?.split("\n--\n")[0], 1500),
      echec: a.status === "erreur" || undefined,
    })),
    reponse_du_prospect: extra?.reponse ? clip(extra.reponse, 4000) : undefined,
    tarifs_connus: offer.length
      ? offer.map((o) => ({ type: OFFER_LABEL[o.type], prix: o.price, dofollow: o.dofollow, notes: o.notes }))
      : prices.length
        ? { tarifs_des_sources_en_euros: { min: prices[0], median: prices[Math.floor(prices.length / 2)], max: prices[prices.length - 1], nombre: prices.length } }
        : undefined,
    commandes: orders.length
      ? orders.map((o) => ({ statut: ORDER_LABEL[o.status], source: o.sourceDomain, cible: o.targetDomain, vente: o.sellPrice, achat: o.buyPrice }))
      : undefined,
    prix_de_vente_habituels: sales.length
      ? { moyenne: Math.round(sales.reduce((a, o) => a + o.sellPrice, 0) / sales.length), marge_moyenne: Math.round(sales.reduce((a, o) => a + margin(o), 0) / sales.length) }
      : undefined,
    analyse: skill !== "analyse" && p.analysis ? p.analysis.result : undefined,
    expediteur: { nom: crm.settings.fromName || undefined },
  };
}
