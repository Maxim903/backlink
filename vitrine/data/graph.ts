// Fictional editorial network shown in the 3D scene (and in its static fallback image).
// Generated deterministically (same graph on every load): replace `buildGraph` with your real data
// (websites, niches, partnerships) while keeping the `GraphNode` / `GraphEdge` shape.
const THEMES = ["Home & garden", "Finance", "Travel", "Health & wellness", "Tech", "Food", "Law", "Sports"] as const;
type Theme = (typeof THEMES)[number];

export interface GraphNode {
  id: number;
  position: [number, number, number];
  /** Fictional influence from 1 to 100: sets the node's size and brightness. */
  influence: number;
  theme: Theme;
  audience: string;
  traffic: number;
  formats: string[];
  priceFrom: number;
}

export type GraphEdge = [number, number];

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FORMAT_NAMES = ["Editorial update", "Guest post", "Sponsored article"];
const AUDIENCES = ["Local", "National", "Niche"];

export function buildGraph(count = 120, seed = 7): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const r = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());

  // Un amas par thématique, répartis sur une sphère (spirale de Fibonacci).
  const centers = THEMES.map((_, i) => {
    const y = 1 - (2 * (i + 0.5)) / THEMES.length;
    const rad = Math.sqrt(1 - y * y);
    const phi = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(phi) * rad * 4.2, y * 3.2, Math.sin(phi) * rad * 4.2] as const;
  });

  const nodes: GraphNode[] = [];
  for (let i = 0; i < count; i++) {
    const t = i % THEMES.length;
    const c = centers[t];
    // Influence en loi de puissance : beaucoup de petits sites, quelques gros.
    const influence = Math.max(1, Math.min(100, Math.round(100 * Math.pow(r(), 2.6))));
    const spread = 1.25;
    const formats = FORMAT_NAMES.filter((_, k) => k === 0 || r() > 0.35);
    nodes.push({
      id: i,
      position: [c[0] + gauss() * spread, c[1] + gauss() * spread * 0.8, c[2] + gauss() * spread],
      influence,
      theme: THEMES[t],
      audience: AUDIENCES[Math.floor(r() * AUDIENCES.length)],
      traffic: Math.round((2_000 + influence * 1_100 + r() * 6_000) / 100) * 100,
      formats,
      priceFrom: Math.round((65 + influence * 2.6 + r() * 45) / 5) * 5,
    });
  }

  // Liens : chaque site rejoint ses 2 voisins les plus proches de la même thématique,
  // plus quelques ponts entre thématiques (les partenariats transverses).
  const edges = new Map<string, GraphEdge>();
  const add = (a: number, b: number) => { if (a !== b) edges.set(a < b ? `${a}-${b}` : `${b}-${a}`, a < b ? [a, b] : [b, a]); };
  const dist = (a: GraphNode, b: GraphNode) => Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1], a.position[2] - b.position[2]);
  for (const n of nodes) {
    const same = nodes.filter((m) => m.theme === n.theme && m.id !== n.id).sort((a, b) => dist(n, a) - dist(n, b));
    add(n.id, same[0].id);
    add(n.id, same[1].id);
    if (r() < 0.14) add(n.id, Math.floor(r() * count));
  }
  return { nodes, edges: [...edges.values()] };
}

export const graph = buildGraph();
