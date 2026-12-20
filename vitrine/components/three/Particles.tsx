"use client";

// Particules lumineuses qui circulent le long des liens : la visibilité partagée d'un site à l'autre.
// Tout le mouvement est calculé sur la carte graphique : chaque point connaît le début et la fin de
// son lien, et le shader le fait glisser de l'un à l'autre selon le temps. Le processeur ne met à jour
// qu'une seule valeur par image (uTime), quel que soit le nombre de particules.
import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { GraphEdge, GraphNode } from "@/data/graph";

const vertex = /* glsl */ `
  attribute vec3 aStart;
  attribute vec3 aEnd;
  attribute float aOffset;
  attribute float aSpeed;
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    // Position sur le lien : 0 = site de départ, 1 = site d'arrivée, en boucle.
    float t = fract(aOffset + uTime * aSpeed);
    vec3 p = mix(aStart, aEnd, t);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    // Taille qui diminue avec la distance (perspective).
    gl_PointSize = uSize * uPixelRatio * (10.0 / -mv.z);
    // Apparition et disparition douces aux deux bouts du lien.
    vAlpha = sin(t * 3.14159);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    // Point rond au bord adouci.
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(uColor * 1.8, a * vAlpha * uOpacity);
  }
`;

export default function Particles({ nodes, edges, perEdge = 2, color = "#3DE0FF" }: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  perEdge?: number;
  color?: string;
}) {
  const dpr = useThree((s) => s.viewport.dpr);
  const material = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const n = edges.length * perEdge;
    const start = new Float32Array(n * 3), end = new Float32Array(n * 3);
    const offset = new Float32Array(n), speed = new Float32Array(n);
    let k = 0;
    edges.forEach(([a, b], i) => {
      for (let j = 0; j < perEdge; j++, k++) {
        // Sens alterné : la visibilité circule dans les deux directions.
        const [from, to] = (i + j) % 2 ? [nodes[a], nodes[b]] : [nodes[b], nodes[a]];
        start.set(from.position, k * 3);
        end.set(to.position, k * 3);
        offset[k] = ((i * 0.618 + j * 0.5) % 1 + 1) % 1;
        speed[k] = 0.06 + ((i * 7 + j * 3) % 10) * 0.012;
      }
    });
    const g = new THREE.BufferGeometry();
    // La position n'est pas utilisée par le shader, mais three.js en a besoin pour dessiner les points.
    g.setAttribute("position", new THREE.BufferAttribute(start, 3));
    g.setAttribute("aStart", new THREE.BufferAttribute(start, 3));
    g.setAttribute("aEnd", new THREE.BufferAttribute(end, 3));
    g.setAttribute("aOffset", new THREE.BufferAttribute(offset, 1));
    g.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
    return g;
  }, [nodes, edges, perEdge]);

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uSize: { value: 5.5 },
    uPixelRatio: { value: dpr },
    uColor: { value: new THREE.Color(color) },
    uOpacity: { value: 1 },
  }), [color, dpr]);

  useFrame((_, delta) => {
    if (material.current) material.current.uniforms.uTime.value += delta;
  });

  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={material}
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
