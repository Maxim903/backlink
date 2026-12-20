import HeroVisual from "../HeroVisual";
import StaticGraph from "../StaticGraph";
import { hero, offer } from "@/data/site";

// Hero: the text (H1, the LCP element) is server-rendered above the visual.
// The visual is decorative: the network of linked websites is described in the text.
export default function Hero() {
  return (
    <section data-hero aria-labelledby="main-title" className="relative isolate flex min-h-[100svh] items-center overflow-hidden bg-paper">
      <HeroVisual>
        <div className="absolute inset-0 bg-[radial-gradient(55%_60%_at_78%_40%,rgba(61,224,255,.16),transparent_70%),radial-gradient(40%_50%_at_90%_85%,rgba(139,92,246,.12),transparent_70%)]" />
        <StaticGraph className="absolute inset-y-0 right-[-20%] h-full w-[120%] opacity-35 md:right-[-8%] md:w-[85%] md:opacity-100" />
      </HeroVisual>
      {/* Veil under the text to keep it legible over the graph. */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(246,248,251,.96)_0%,rgba(246,248,251,.82)_36%,rgba(246,248,251,0)_66%),linear-gradient(0deg,rgba(246,248,251,.95)_0%,rgba(246,248,251,0)_32%)]" />
      {/* The text lets the pointer through to the scene (hovering websites), except on the buttons. */}
      <div className="pointer-events-none relative z-10 mx-auto w-full max-w-7xl px-6 pb-10 pt-24 md:px-10 md:pb-16 md:pt-28">
        <h1 id="main-title" className="max-w-[15ch] font-display text-[clamp(2.2rem,min(6.2vw,8.6svh),5.6rem)] leading-[1.02] tracking-[-0.015em] text-ink">
          {hero.title}
        </h1>
        <p className="mt-5 max-w-[56ch] text-base leading-relaxed text-muted sm:text-lg md:mt-7 md:text-xl">{hero.subtitle}</p>
        <div className="pointer-events-auto mt-7 flex flex-wrap gap-3 md:mt-10 md:gap-4">
          <a href={hero.primary.href} className="rounded-full bg-accent px-5 py-3 md:px-6 md:py-3.5 font-medium text-white transition-colors hover:bg-ink">
            {hero.primary.label}
          </a>
          <a href={offer.cta.href} className="rounded-full border border-accent/50 bg-surface/70 px-5 py-3 md:px-6 md:py-3.5 font-medium text-accent transition-colors hover:border-accent hover:bg-surface">
            {offer.cta.label}
          </a>
          <a href={hero.secondary.href} className="rounded-full border border-violet/50 bg-surface/70 px-5 py-3 md:px-6 md:py-3.5 font-medium text-violet transition-colors hover:border-violet hover:bg-surface">
            {hero.secondary.label}
          </a>
        </div>
      </div>
    </section>
  );
}
