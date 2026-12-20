import Section from "./Section";
import { contact, mailto, publishers } from "@/data/site";

export default function Publishers() {
  return (
    <Section id="publishers" tone="mist" title={publishers.title} intro={publishers.intro}>
      <dl className="divide-y divide-line border-y border-line">
        {publishers.points.map((p) => (
          <div key={p.title} className="grid gap-2 py-6 sm:grid-cols-[14rem_1fr] sm:gap-8">
            <dt className="font-display text-2xl text-violet">{p.title}</dt>
            <dd className="leading-relaxed text-muted">{p.text}</dd>
          </div>
        ))}
      </dl>
      <div id="submit-website" className="mt-12 scroll-mt-28">
        <h3 className="font-display text-3xl text-ink">{contact.publisher.title}</h3>
        <p className="mt-3 max-w-[58ch] leading-relaxed text-muted">{contact.publisher.text}</p>
        <a href={mailto(contact.publisher.subject)} className="mt-6 inline-block rounded-full bg-violet px-6 py-3.5 font-medium text-white transition-colors hover:bg-ink">
          {contact.publisher.label}
        </a>
      </div>
    </Section>
  );
}
