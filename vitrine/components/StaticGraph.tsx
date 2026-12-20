// Image statique du réseau (SVG rendu côté serveur) : affichée d'emblée, et seule affichée sur mobile ou
// en mouvement réduit. Même graphe que la scène 3D, projeté en perspective, sans JavaScript.
import { graph } from "@/data/graph";

const ROT = 0.6; // angle de vue (radians) autour de l'axe vertical
const TILT = 0.25;

function project([x, y, z]: [number, number, number]) {
  const cx = Math.cos(ROT), sx = Math.sin(ROT), ct = Math.cos(TILT), st = Math.sin(TILT);
  const x1 = x * cx + z * sx, z1 = -x * sx + z * cx;
  const y1 = y * ct - z1 * st, z2 = y * st + z1 * ct;
  const s = 14 / (14 - z2); // perspective
  return { x: 500 + x1 * s * 62, y: 400 - y1 * s * 62, s, depth: z2 };
}

export default function StaticGraph({ className = "" }: { className?: string }) {
  const pts = graph.nodes.map((n) => project(n.position));
  const r1 = (v: number) => Math.round(v * 10) / 10;
  return (
    <svg viewBox="0 0 1000 800" className={className} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="sg-node">
          <stop offset="0" stopColor="#E9FBFF" />
          <stop offset="0.45" stopColor="#3DE0FF" />
          <stop offset="1" stopColor="#8B5CF6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g stroke="#7C8CFF" strokeOpacity="0.22" strokeWidth="1">
        {graph.edges.map(([a, b]) => (
          <line key={`${a}-${b}`} x1={r1(pts[a].x)} y1={r1(pts[a].y)} x2={r1(pts[b].x)} y2={r1(pts[b].y)} />
        ))}
      </g>
      <g>
        {graph.nodes.map((n, i) => {
          const p = pts[i];
          const r = (3 + n.influence * 0.16) * p.s;
          // Les sites du fond sont plus sombres (même idée que le brouillard de la scène 3D).
          const o = Math.max(0.25, Math.min(1, 0.55 + p.depth / 10));
          return n.influence > 45
            ? <circle key={n.id} cx={r1(p.x)} cy={r1(p.y)} r={r1(r * 2.2)} fill="url(#sg-node)" opacity={o} />
            : <circle key={n.id} cx={r1(p.x)} cy={r1(p.y)} r={r1(r)} fill={n.influence > 20 ? "#5FB8FF" : "#8B5CF6"} opacity={o} />;
        })}
      </g>
    </svg>
  );
}
