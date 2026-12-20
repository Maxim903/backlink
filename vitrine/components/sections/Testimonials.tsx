import Section from "./Section";
import { testimonials } from "@/data/site";

// Témoignages : seuls les témoignages réels (renseignés dans data/site.ts) sont publiés.
// Tant qu'il n'y en a pas, des emplacements vides sont affichés en développement uniquement.
export default function Testimonials() {
  const real = testimonials.filter((t) => t.quote.trim() && t.author.trim());
  const showSlots = !real.length && process.env.NODE_ENV !== "production";
  if (!real.length && !showSlots) return null;
  return (
    <Section id="temoignages" tone="deep" title="Ils travaillent avec nous">
      <ul className="grid gap-10 md:grid-cols-2">
        {real.map((t) => (
          <li key={t.author}>
            <figure>
              <blockquote className="font-display text-2xl leading-snug text-ink">« {t.quote} »</blockquote>
              <figcaption className="mt-4 text-muted">{t.author}, {t.role}</figcaption>
            </figure>
          </li>
        ))}
        {showSlots && testimonials.map((t, i) => (
          <li key={i} className="rounded-md border border-dashed border-line p-6 text-muted">
            Emplacement de témoignage {i + 1} ({t.role}) : à compléter dans data/site.ts avec un témoignage réel. Cet encadré n&apos;apparaît pas en production.
          </li>
        ))}
      </ul>
    </Section>
  );
}
