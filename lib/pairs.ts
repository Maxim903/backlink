// Couples d'intermédiation : pour un domaine cible, les domaines sources qui font des liens
// vers des sites de la même niche (ses « pairs ») mais pas encore vers lui.
//
//   Méthode A : un appel backlinks/domain_intersection par cible
//               (targets = pairs, exclude_targets = [cible], mode partial).
//   Méthode B : calcul local à partir des domaines référents / backlinks récupérés à l'étape 4.

export type PairMethod = "A" | "B";

export interface Pair {
  target: string;
  source: string;
  /** Pairs de la cible vers lesquels la source fait déjà des liens. */
  peers: string[];
  peersCount: number;
  /** Liens de la source vers ces pairs. */
  backlinks: number;
  rank: number | null;
  spamScore: number | null;
  totalEtv?: number | null;
  totalKeywords?: number | null;
  method: PairMethod;
  /** Méthode B seulement : liens existants de la source vers la cible non vérifiables (étape 4 non faite pour la cible). */
  unverified?: boolean;
}

export interface PairRun {
  at: string;
  method: PairMethod;
  peers: string[];
  count: number;
  /** Méthode B : la cible n'a pas de domaines référents récupérés, les liens existants ne sont pas exclus. */
  unverified?: boolean;
}

export const pairKey = (p: Pair) => `${p.target}|${p.source}`;

const norm = (v: unknown) =>
  typeof v === "string"
    ? v.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/^www\./, "").replace(/:\d+$/, "")
    : "";

/** Pairs d'une cible : les autres domaines du groupe, dans l'ordre donné, au plus `max`. */
export function peersOf(target: string, pool: string[], max: number): string[] {
  return [...new Set(pool)].filter((d) => d !== target).slice(0, max);
}

export function sortPairs(pairs: Pair[]): Pair[] {
  return [...pairs].sort(
    (a, b) => b.peersCount - a.peersCount || (b.rank ?? -1) - (a.rank ?? -1) || b.backlinks - a.backlinks,
  );
}

/** Méthode A : transforme les éléments renvoyés par domain_intersection pour une cible. */
export function pairsFromIntersection(target: string, peers: string[], items: any[]): Pair[] {
  const excluded = new Set([target, ...peers]);
  const out: Pair[] = [];
  for (const it of items ?? []) {
    const inter = it?.domain_intersection ?? {};
    const linked: string[] = [];
    let source = "";
    let backlinks = 0;
    let rank: number | null = null;
    let spam: number | null = null;
    for (const [idx, entry] of Object.entries<any>(inter)) {
      if (!entry) continue;
      linked.push(peers[Number(idx) - 1] ?? idx);
      // Le domaine source est le champ qui ne correspond ni à la cible ni à un pair.
      const candidate = [entry.domain, entry.referring_domain, entry.target].map(norm).find((v) => v && !excluded.has(v));
      if (candidate) source = candidate;
      backlinks += Number(entry.backlinks ?? 0);
      if (typeof entry.rank === "number") rank = Math.max(rank ?? 0, entry.rank);
      if (typeof entry.backlinks_spam_score === "number") spam = Math.max(spam ?? 0, entry.backlinks_spam_score);
    }
    if (!source || excluded.has(source)) continue;
    out.push({ target, source, peers: linked, peersCount: linked.length, backlinks, rank, spamScore: spam, method: "A" });
  }
  return sortPairs(out);
}

/** Données de l'étape 4 pour un domaine (forme de State.backlinks[domaine]). */
export interface DomainLinks { referring?: any[]; backlinks?: any[] }

/** Domaines qui font des liens vers un domaine, d'après l'étape 4 ; null si rien n'a été récupéré. */
export function linkingDomains(data?: DomainLinks): Map<string, { backlinks: number; rank: number | null; spam: number | null }> | null {
  if (!data || (!data.referring && !data.backlinks)) return null;
  const m = new Map<string, { backlinks: number; rank: number | null; spam: number | null }>();
  for (const r of data.referring ?? []) {
    const d = norm(r.domain);
    if (!d) continue;
    m.set(d, {
      backlinks: Number(r.backlinks ?? 0),
      rank: typeof r.rank === "number" ? r.rank : null,
      spam: typeof r.backlinks_spam_score === "number" ? r.backlinks_spam_score : null,
    });
  }
  // Les backlinks complètent : domaines sources absents de la liste des référents.
  for (const b of data.backlinks ?? []) {
    const d = norm(b.domain_from ?? b.url_from);
    if (!d) continue;
    const cur = m.get(d);
    if (cur && data.referring) continue; // déjà compté via les référents
    const rank = typeof b.domain_from_rank === "number" ? b.domain_from_rank : null;
    m.set(d, {
      backlinks: (cur?.backlinks ?? 0) + 1,
      rank: cur?.rank ?? rank,
      spam: cur?.spam ?? null,
    });
  }
  return m;
}

/** Méthode B : couples d'une cible à partir des données de l'étape 4 (aucun appel). */
export function pairsFromLocal(
  target: string,
  peers: string[],
  links: Record<string, DomainLinks | undefined>,
): { pairs: Pair[]; peersWithData: string[]; unverified: boolean } {
  const existing = linkingDomains(links[target]);
  const excluded = new Set([target, ...peers]);
  const acc = new Map<string, Pair>();
  const peersWithData: string[] = [];
  for (const peer of peers) {
    const src = linkingDomains(links[peer]);
    if (!src) continue;
    peersWithData.push(peer);
    for (const [source, s] of src) {
      if (excluded.has(source) || existing?.has(source)) continue;
      const p = acc.get(source) ?? {
        target, source, peers: [], peersCount: 0, backlinks: 0, rank: null, spamScore: null, method: "B" as const,
        unverified: !existing,
      };
      p.peers.push(peer);
      p.peersCount = p.peers.length;
      p.backlinks += s.backlinks;
      if (s.rank != null) p.rank = Math.max(p.rank ?? 0, s.rank);
      if (s.spam != null) p.spamScore = Math.max(p.spamScore ?? 0, s.spam);
      acc.set(source, p);
    }
  }
  return { pairs: sortPairs([...acc.values()]), peersWithData, unverified: !existing };
}

// ---------------------------------------------------------------------------
// Vues agrégées (sans appel) : par source (vendeurs à recruter) et par cible (acheteurs à démarcher)

export interface SourceRow {
  source: string;
  /** Nombre de cibles pour lesquelles la source est une opportunité. */
  targetsCount: number;
  targets: string[];
  /** Pairs distincts vers lesquels la source fait des liens (toutes cibles confondues). */
  peersCount: number;
  backlinks: number;
  rank: number | null;
  spamScore: number | null;
  totalEtv?: number | null;
}

export function bySource(pairs: Pair[]): SourceRow[] {
  const m = new Map<string, SourceRow & { peerSet: Set<string>; linksByPeer: Map<string, number> }>();
  for (const p of pairs) {
    const r = m.get(p.source) ?? {
      source: p.source, targetsCount: 0, targets: [], peersCount: 0, backlinks: 0, rank: null, spamScore: null,
      peerSet: new Set<string>(), linksByPeer: new Map<string, number>(),
    };
    if (!r.targets.includes(p.target)) r.targets.push(p.target);
    r.targetsCount = r.targets.length;
    for (const peer of p.peers) r.peerSet.add(peer);
    r.peersCount = r.peerSet.size;
    // Les mêmes liens réapparaissent pour chaque cible : on garde le maximum par pair, pas la somme.
    const perPeer = p.peers.length ? p.backlinks / p.peers.length : 0;
    for (const peer of p.peers) r.linksByPeer.set(peer, Math.max(r.linksByPeer.get(peer) ?? 0, perPeer));
    r.backlinks = Math.round([...r.linksByPeer.values()].reduce((s, v) => s + v, 0));
    if (p.rank != null) r.rank = Math.max(r.rank ?? 0, p.rank);
    if (p.spamScore != null) r.spamScore = Math.max(r.spamScore ?? 0, p.spamScore);
    if (p.totalEtv != null) r.totalEtv = p.totalEtv;
    m.set(p.source, r);
  }
  return [...m.values()]
    .map(({ peerSet, linksByPeer, ...r }) => r)
    .sort((a, b) => b.targetsCount - a.targetsCount || b.peersCount - a.peersCount || (b.rank ?? -1) - (a.rank ?? -1));
}

export interface TargetRow {
  target: string;
  /** Couples affichés (après filtres). */
  pairs: number;
  /** Couples avant filtres. */
  pairsTotal: number;
  /** Couples dont la source est liée à au moins 3 pairs. */
  strong: number;
  bestSources: string[];
  /** Domaines référents de la cible (étape 4), et moyenne de ses pairs. */
  referring: number | null;
  peersReferring: number | null;
  method?: PairMethod;
  at?: string;
}

export function byTarget(
  shown: Pair[],
  all: Pair[],
  runs: Record<string, PairRun>,
  referringOf: (domain: string) => number | null,
): TargetRow[] {
  const targets = [...new Set([...Object.keys(runs), ...all.map((p) => p.target)])];
  return targets
    .map((target) => {
      const mine = sortPairs(shown.filter((p) => p.target === target));
      const peers = runs[target]?.peers ?? [];
      const peerVals = peers.map(referringOf).filter((v): v is number => v != null);
      return {
        target,
        pairs: mine.length,
        pairsTotal: all.filter((p) => p.target === target).length,
        strong: mine.filter((p) => p.peersCount >= 3).length,
        bestSources: mine.slice(0, 3).map((p) => p.source),
        referring: referringOf(target),
        peersReferring: peerVals.length ? Math.round(peerVals.reduce((s, v) => s + v, 0) / peerVals.length) : null,
        method: runs[target]?.method,
        at: runs[target]?.at,
      };
    })
    .sort((a, b) => b.pairs - a.pairs || b.strong - a.strong);
}
