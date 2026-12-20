"use client";

// Scène 3D de l'en-tête. Chargée à part (import dynamique, sans rendu serveur) une fois la page affichée :
// elle ne bloque ni le texte ni le LCP, et n'est jamais chargée sur mobile ou en mouvement réduit.
//   - Rendu limité : densité de pixels 1 à 1,5, abaissée automatiquement si l'appareil peine.
//   - Rendu suspendu quand l'en-tête n'est plus visible ou que l'onglet est en arrière-plan.
//   - Au défilement (GSAP ScrollTrigger), la caméra recule et la scène s'estompe.
import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { graph } from "@/data/graph";
import NetworkGraph, { type HoverInfo } from "./NetworkGraph";

const PAPER = "#F6F8FB";
const fmtInt = new Intl.NumberFormat("en-US");

export default function HeroScene({ onReady }: { onReady?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const [visible, setVisible] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [dpr, setDpr] = useState(1.5);
  const [hover, setHover] = useState<HoverInfo | null>(null);

  // Pause : en-tête hors de l'écran, ou onglet inactif.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    const onVis = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  // Défilement : avancement de 0 (en haut) à 1 (en-tête sorti de l'écran), et fondu de la scène.
  useEffect(() => {
    const el = box.current;
    const hero = el?.closest("[data-hero]");
    if (!el || !hero) return;
    let kill = () => {};
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      gsap.registerPlugin(ScrollTrigger);
      const st = ScrollTrigger.create({
        trigger: hero,
        start: "top top",
        end: "bottom top",
        scrub: true,
        onUpdate: (self) => {
          progress.current = self.progress;
          el.style.opacity = String(Math.max(0, 1 - self.progress * 1.25));
        },
      });
      kill = () => st.kill();
    })();
    return () => kill();
  }, []);

  const running = visible && tabVisible;

  return (
    <div ref={box} className="absolute inset-0" aria-hidden="true">
      <Canvas
        dpr={[1, dpr]}
        frameloop={running ? "always" : "never"}
        camera={{ position: [0, 0, 14], fov: 42, near: 0.1, far: 60 }}
        gl={{ antialias: false, powerPreference: "high-performance", alpha: false, stencil: false }}
        onCreated={() => requestAnimationFrame(() => onReady?.())}
        onPointerMissed={() => setHover(null)}
      >
        <color attach="background" args={[PAPER]} />
        {/* Subtle depth fog: distant websites fade into the light background. */}
        <fog attach="fog" args={[PAPER, 13, 27]} />
        {/* Densité de pixels abaissée à 1 si l'appareil n'arrive pas à suivre. */}
        <PerformanceMonitor onDecline={() => setDpr(1)} />
        <NetworkGraph nodes={graph.nodes} edges={graph.edges} hovered={hover?.node.id ?? null} onHover={setHover} progress={progress} />
        {/* Bloom léger : seul le site survolé dépasse le seuil et rayonne (fond clair : le reste reste net). */}
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.6} luminanceThreshold={1} luminanceSmoothing={0.1} mipmapBlur radius={0.55} />
        </EffectComposer>
      </Canvas>

      {hover && (
        <div
          className="pointer-events-none absolute z-10 w-60 rounded-md border border-line bg-surface/95 p-3 text-sm text-ink shadow-[0_8px_24px_rgba(11,16,32,.12)]"
          style={{ left: Math.min(hover.x + 16, (box.current?.clientWidth ?? 0) - 256), top: Math.max(8, hover.y - 20) }}
        >
          <p className="font-display text-base">{hover.node.theme}</p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-muted">
            <dt>Audience</dt><dd className="text-ink">{hover.node.audience}</dd>
            <dt>Traffic</dt><dd className="text-ink">{fmtInt.format(hover.node.traffic)} visits / month</dd>
            <dt>Formats</dt><dd className="text-ink">{hover.node.formats.join(", ")}</dd>
            <dt>From</dt><dd className="font-medium text-accent">${hover.node.priceFrom}</dd>
          </dl>
          <p className="mt-2 text-xs text-muted">Demo website</p>
        </div>
      )}
    </div>
  );
}
