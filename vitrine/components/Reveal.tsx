"use client";

// Fait apparaître les enfants marqués [data-reveal] au défilement (GSAP ScrollTrigger), un par un.
// Le contenu est visible sans JavaScript et en mouvement réduit : l'animation ne fait que l'accompagner.
import { useEffect, useRef } from "react";

export default function Reveal({ children, className }: { children: React.ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let kill = () => {};
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      gsap.registerPlugin(ScrollTrigger);
      const items = el.querySelectorAll<HTMLElement>("[data-reveal]");
      const ctx = gsap.context(() => {
        items.forEach((item) => {
          gsap.from(item, {
            opacity: 0, y: 32, duration: 0.8, ease: "power3.out",
            scrollTrigger: { trigger: item, start: "top 85%", once: true },
          });
        });
      }, el);
      kill = () => ctx.revert();
    })();
    return () => kill();
  }, []);
  return <div ref={box} className={className}>{children}</div>;
}
