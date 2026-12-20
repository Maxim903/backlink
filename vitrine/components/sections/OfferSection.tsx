import Section from "./Section";
import { formats, mailto, offer, usd } from "@/data/site";

// What we can place: niches, formats with indicative starting prices, and how websites are chosen.
// No public list of websites: each advertiser gets a selection made for their niche.
export default function OfferSection() {
  return (
    <Section
      id="offer"
      tone="mist"
      title="What we can place"
      intro="We do not publish a list of websites. For each campaign, we hand-pick websites that fit your niche, your market and your budget."
    >
      <div className="space-y-14">
        <div>
          <h3 className="text-sm font-medium uppercase tracking-[0.12em] text-muted">Niches we cover</h3>
          <ul className="mt-4 flex flex-wrap gap-2">
            {offer.niches.map((n) => (
              <li key={n} className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm text-ink">{n}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">The main categories of Google&apos;s content taxonomy. Each one covers many sub-niches: ask us about yours.</p>
        </div>

        <div>
          <h3 className="text-sm font-medium uppercase tracking-[0.12em] text-muted">Formats and starting prices</h3>
          <ul className="mt-4 grid gap-4 sm:grid-cols-3">
            {formats.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-4 rounded-xl border border-line border-t-2 border-t-accent bg-surface p-5 sm:flex-col sm:items-start sm:justify-start">
                <p className="font-display text-2xl text-ink">{f.name}</p>
                <p className="text-right sm:mt-3 sm:text-left">
                  <span className="block text-sm text-muted">from</span>
                  <span className="font-display text-3xl text-accent sm:text-4xl">{usd(offer.priceFrom[f.id])}</span>
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">Indicative prices per placement. The final price depends on the website and is confirmed in your selection before you order.</p>
        </div>

        <div>
          <h3 className="text-sm font-medium uppercase tracking-[0.12em] text-muted">How we choose websites</h3>
          <dl className="mt-5 grid gap-x-10 gap-y-7 sm:grid-cols-2">
            {offer.criteria.map((c) => (
              <div key={c.title} className="border-l-2 border-violet/40 pl-5">
                <dt className="text-lg font-medium text-ink">{c.title}</dt>
                <dd className="mt-1.5 leading-relaxed text-muted">{c.text}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-surface p-6 ring-1 ring-line">
          <p className="max-w-[46ch] text-ink">Tell us about your website and your budget. Your selection arrives within two business days, free and with no commitment.</p>
          <a href={mailto(offer.cta.subject)} className="rounded-full bg-accent px-5 py-3 font-medium text-white transition-colors hover:bg-ink">{offer.cta.label}</a>
        </div>
      </div>
    </Section>
  );
}
