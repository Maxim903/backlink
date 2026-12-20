import Section from "./Section";
import { testimonials } from "@/data/site";

// Testimonials: only real testimonials (filled in data/site.ts) are published.
// Until there are some, empty slots are shown in development only.
export default function Testimonials() {
  const real = testimonials.filter((t) => t.quote.trim() && t.author.trim());
  const showSlots = !real.length && process.env.NODE_ENV !== "production";
  if (!real.length && !showSlots) return null;
  return (
    <Section id="testimonials" tone="mist" title="What our partners say">
      <ul className="grid gap-10 md:grid-cols-2">
        {real.map((t) => (
          <li key={t.author}>
            <figure>
              <blockquote className="font-display text-2xl leading-snug text-ink">“{t.quote}”</blockquote>
              <figcaption className="mt-4 text-muted">{t.author}, {t.role}</figcaption>
            </figure>
          </li>
        ))}
        {showSlots && testimonials.map((t, i) => (
          <li key={i} className="rounded-md border border-dashed border-line bg-surface p-6 text-muted">
            Testimonial slot {i + 1} ({t.role}): fill in data/site.ts with a real testimonial. This box is not shown in production.
          </li>
        ))}
      </ul>
    </Section>
  );
}
