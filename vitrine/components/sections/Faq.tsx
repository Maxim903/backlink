import Section from "./Section";
import { faq } from "@/data/site";

// FAQ: expandable questions (no JavaScript needed) and schema.org FAQPage markup for search engines.
export default function Faq() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  return (
    <Section id="faq" title="Frequently asked questions">
      <div className="divide-y divide-line border-y border-line">
        {faq.map((f) => (
          <details key={f.q} className="group py-2">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-ink">
              <h3 className="font-display text-2xl">{f.q}</h3>
              <span aria-hidden="true" className="text-2xl text-accent transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="max-w-[62ch] pb-5 leading-relaxed text-muted">{f.a}</p>
          </details>
        ))}
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </Section>
  );
}
