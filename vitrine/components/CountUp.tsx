"use client";

// Chiffre animé : la valeur finale est rendue côté serveur (lisible par les moteurs et sans JavaScript),
// puis rejouée de 0 à la valeur quand le chiffre arrive à l'écran.
import { useEffect, useRef } from "react";

const fmt = new Intl.NumberFormat("fr-FR");

export default function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = el.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight) return; // déjà visible au chargement : on n'efface pas le chiffre
    let kill = () => {};
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      gsap.registerPlugin(ScrollTrigger);
      const state = { v: 0 };
      const tween = gsap.to(state, {
        v: value, duration: 1.6, ease: "power2.out", paused: true,
        onUpdate: () => { node.textContent = fmt.format(Math.round(state.v)) + suffix; },
      });
      node.textContent = fmt.format(0) + suffix;
      const st = ScrollTrigger.create({ trigger: node, start: "top 90%", once: true, onEnter: () => tween.play() });
      kill = () => { st.kill(); tween.kill(); node.textContent = fmt.format(value) + suffix; };
    })();
    return () => kill();
  }, [value, suffix]);
  return <span ref={el}>{fmt.format(value) + suffix}</span>;
}
