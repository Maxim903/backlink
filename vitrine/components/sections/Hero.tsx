import HeroVisual from "../HeroVisual";
import StaticGraph from "../StaticGraph";
import { hero } from "@/data/site";

// En-tête : le texte (H1, élément LCP) est rendu côté serveur au-dessus du visuel.
// Le visuel est décoratif : le réseau de sites reliés est décrit dans le texte.
export default function Hero() {
  return (
    <section data-hero aria-labelledby="titre-principal" className="relative isolate flex min-h-[100svh] items-end overflow-hidden bg-night">
      <HeroVisual>
        <StaticGraph className="absolute inset-y-0 right-[-20%] h-full w-[120%] opacity-60 md:right-[-8%] md:w-[85%] md:opacity-100" />
      </HeroVisual>
      {/* Voile sous le texte pour garder un contraste suffisant au-dessus du graphe. */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(11,16,32,.94)_0%,rgba(11,16,32,.75)_38%,rgba(11,16,32,0)_70%),linear-gradient(0deg,rgba(11,16,32,.9)_0%,rgba(11,16,32,0)_35%)]" />
      {/* Le texte laisse passer la souris vers la scène (survol des sites), sauf sur les boutons. */}
      <div className="pointer-events-none relative z-10 mx-auto w-full max-w-7xl px-6 pb-20 pt-36 md:px-10 md:pb-28">
        <h1 id="titre-principal" className="max-w-[15ch] font-display text-[clamp(2.6rem,6.2vw,5.6rem)] leading-[1.02] tracking-[-0.015em] text-ink">
          {hero.title}
        </h1>
        <p className="mt-7 max-w-[56ch] text-lg leading-relaxed text-muted md:text-xl">{hero.subtitle}</p>
        <div className="pointer-events-auto mt-10 flex flex-wrap gap-4">
          <a href={hero.primary.href} className="rounded-full bg-cyan px-6 py-3.5 font-medium text-night transition-colors hover:bg-white">
            {hero.primary.label}
          </a>
          <a href={hero.secondary.href} className="rounded-full border border-violet-soft/70 px-6 py-3.5 font-medium text-ink transition-colors hover:border-violet-soft hover:bg-violet/20">
            {hero.secondary.label}
          </a>
        </div>
      </div>
    </section>
  );
}
