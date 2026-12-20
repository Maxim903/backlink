"use client";

// Choisit le visuel de l'en-tête : l'image statique (rendue côté serveur, toujours présente) et, sur
// ordinateur sans « mouvement réduit », avec une carte graphique, la scène 3D chargée à la première interaction.
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const HeroScene = dynamic(() => import("./three/HeroScene"), { ssr: false });

function canRun3d() {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (window.matchMedia("(max-width: 900px), (pointer: coarse)").matches) return false;
  // Connexion lente ou économie de données : on garde l'image.
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (c?.saveData || /(^|-)2g$/.test(c?.effectiveType ?? "")) return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    // Rendu logiciel (pas de carte graphique utilisable) : la 3D serait saccadée et bloquerait la page.
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    if (/swiftshader|llvmpipe|software|softpipe/i.test(renderer) && !new URLSearchParams(location.search).has("3d")) return false;
    return true;
  } catch {
    return false;
  }
}

const INTERACTIONS = ["pointermove", "pointerdown", "wheel", "scroll", "keydown", "touchstart"] as const;

export default function HeroVisual({ children }: { children: React.ReactNode }) {
  const [load3d, setLoad3d] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // La 3D se charge à la première interaction (souris, défilement, clavier), une fois la page chargée :
    // le contenu et ses mesures de performance ne sont jamais en concurrence avec elle. Jusque-là,
    // l'image statique du même réseau est affichée.
    let idle = 0;
    const go = () => {
      INTERACTIONS.forEach((e) => window.removeEventListener(e, go));
      if (!canRun3d()) return;
      const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 50));
      idle = ric(() => setLoad3d(true), { timeout: 600 });
    };
    const arm = () => INTERACTIONS.forEach((e) => window.addEventListener(e, go, { passive: true, once: true }));
    if (document.readyState === "complete") arm();
    else window.addEventListener("load", arm, { once: true });
    return () => {
      window.removeEventListener("load", arm);
      INTERACTIONS.forEach((e) => window.removeEventListener(e, go));
      window.cancelIdleCallback?.(idle);
    };
  }, []);

  return (
    <div className="absolute inset-0" aria-hidden="true">
      <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-0" : "opacity-100"}`}>{children}</div>
      {load3d && (
        <div className={`absolute inset-0 transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}>
          <HeroScene onReady={() => setReady(true)} />
        </div>
      )}
    </div>
  );
}
