"use client";

// Le réseau éditorial : un nœud par site, un trait par partenariat.
//   - Les 120 nœuds sont dessinés en un seul appel (InstancedMesh) : une sphère répétée, avec pour
//     chaque site sa position, sa taille et sa couleur (selon son influence).
//   - Les liens sont un seul objet LineSegments ; ceux du site survolé sont redessinés par-dessus.
//   - Le graphe tourne lentement et s'incline vers la souris avec de l'inertie.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { GraphEdge, GraphNode } from "@/data/graph";
import Particles from "./Particles";

const CYAN = new THREE.Color("#3DE0FF");
const VIOLET = new THREE.Color("#8B5CF6");
const WHITE = new THREE.Color("#FFFFFF");

/** Couleur d'un nœud : violet pour les petits sites, cyan pour les plus influents, plus lumineux quand l'influence monte. */
function nodeColor(influence: number, boost = 1) {
  const t = influence / 100;
  // Valeurs supérieures à 1 : seules elles dépassent le seuil du bloom, donc seuls les gros sites rayonnent.
  return VIOLET.clone().lerp(CYAN, Math.min(1, t * 1.4)).multiplyScalar((0.55 + t * 1.5) * boost);
}

const nodeScale = (influence: number) => 0.06 + (influence / 100) * 0.24;

export interface HoverInfo { node: GraphNode; x: number; y: number }

export default function NetworkGraph({ nodes, edges, hovered, onHover, progress }: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  hovered: number | null;
  onHover: (h: HoverInfo | null) => void;
  /** Avancement du défilement sur l'en-tête (0 à 1), lu à chaque image. */
  progress: React.RefObject<number>;
}) {
  const tilt = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const edgeMaterial = useRef<THREE.LineBasicMaterial>(null);

  // Liens voisins de chaque nœud, pour la mise en évidence au survol.
  const neighbours = useMemo(() => {
    const m = new Map<number, number[]>();
    edges.forEach(([a, b], i) => { m.set(a, [...(m.get(a) ?? []), i]); m.set(b, [...(m.get(b) ?? []), i]); });
    return m;
  }, [edges]);

  // Position, taille et couleur de chaque instance (une fois).
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const o = new THREE.Object3D();
    nodes.forEach((n, i) => {
      o.position.set(...n.position);
      o.scale.setScalar(nodeScale(n.influence));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, nodeColor(n.influence));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [nodes]);

  // Survol : le site s'illumine, ses voisins aussi, les autres s'atténuent.
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const linked = new Set<number>();
    if (hovered !== null) for (const i of neighbours.get(hovered) ?? []) { linked.add(edges[i][0]); linked.add(edges[i][1]); }
    nodes.forEach((n, i) => {
      const c = hovered === null ? nodeColor(n.influence)
        : i === hovered ? WHITE.clone().multiplyScalar(2.4)
        : linked.has(i) ? nodeColor(n.influence, 1.6)
        : nodeColor(n.influence, 0.35);
      m.setColorAt(i, c);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [hovered, nodes, edges, neighbours]);

  const edgeGeometry = useMemo(() => {
    const pos = new Float32Array(edges.length * 6);
    edges.forEach(([a, b], i) => { pos.set(nodes[a].position, i * 6); pos.set(nodes[b].position, i * 6 + 3); });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, [nodes, edges]);

  const highlightGeometry = useMemo(() => {
    const list = hovered === null ? [] : neighbours.get(hovered) ?? [];
    const pos = new Float32Array(Math.max(1, list.length) * 6);
    list.forEach((ei, i) => { pos.set(nodes[edges[ei][0]].position, i * 6); pos.set(nodes[edges[ei][1]].position, i * 6 + 3); });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setDrawRange(0, list.length * 2);
    return g;
  }, [hovered, neighbours, nodes, edges]);

  useEffect(() => () => { edgeGeometry.dispose(); }, [edgeGeometry]);
  useEffect(() => () => { highlightGeometry.dispose(); }, [highlightGeometry]);

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.05); // évite un saut après une pause du rendu
    // Rotation lente, ralentie pendant le survol pour faciliter la lecture de l'étiquette.
    if (spin.current) spin.current.rotation.y += d * (hovered === null ? 0.06 : 0.015);
    // Parallaxe : on s'approche de l'inclinaison voulue de 4 % par image (effet d'inertie).
    if (tilt.current) {
      const k = 1 - Math.pow(0.04, d);
      tilt.current.rotation.x += (state.pointer.y * 0.22 - tilt.current.rotation.x) * k;
      tilt.current.rotation.z += (-state.pointer.x * 0.12 - tilt.current.rotation.z) * k;
      tilt.current.rotation.y += (state.pointer.x * 0.3 - tilt.current.rotation.y) * k;
    }
    // Défilement : la caméra recule et les liens s'estompent.
    const p = progress.current ?? 0;
    state.camera.position.z = 14 + p * 12;
    if (edgeMaterial.current) edgeMaterial.current.opacity = 0.22 * (1 - p);
  });

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (e.instanceId === undefined) return;
    e.stopPropagation();
    onHover({ node: nodes[e.instanceId], x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY });
  };

  return (
    // Décalé vers la droite pour laisser le titre lisible à gauche.
    <group ref={tilt} position={[3.6, 0.2, 0]}>
      <group ref={spin}>
        <instancedMesh ref={mesh} args={[undefined, undefined, nodes.length]} onPointerMove={onMove} onPointerOut={() => onHover(null)}>
          <sphereGeometry args={[1, 18, 14]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
        <lineSegments geometry={edgeGeometry}>
          <lineBasicMaterial ref={edgeMaterial} color="#7C8CFF" transparent opacity={0.22} depthWrite={false} />
        </lineSegments>
        <lineSegments geometry={highlightGeometry}>
          <lineBasicMaterial color={CYAN.clone().multiplyScalar(2)} toneMapped={false} transparent opacity={0.95} depthWrite={false} />
        </lineSegments>
        <Particles nodes={nodes} edges={edges} />
      </group>
    </group>
  );
}
