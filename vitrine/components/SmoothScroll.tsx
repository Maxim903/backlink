"use client";

// Défilement fluide (Lenis), synchronisé avec GSAP ScrollTrigger. Désactivé en mouvement réduit
// et sur écran tactile (le défilement natif y est déjà fluide). Chargé après l'affichage.
import { useEffect } from "react";

export default function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce), (pointer: coarse)").matches) return;
    let destroy = () => {};
    let cancelled = false;
    (async () => {
      const [{ default: Lenis }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import("lenis"), import("gsap"), import("gsap/ScrollTrigger"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      // Ancres (#catalogue…) gérées par Lenis ; le focus clavier reste celui du navigateur.
      const lenis = new Lenis({ anchors: true, lerp: 0.12 });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (t: number) => lenis.raf(t * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      destroy = () => { gsap.ticker.remove(tick); lenis.destroy(); };
    })();
    return () => { cancelled = true; destroy(); };
  }, []);
  return null;
}
