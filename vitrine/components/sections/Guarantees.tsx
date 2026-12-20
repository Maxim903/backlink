import Section from "./Section";
import { guarantees } from "@/data/site";

export default function Guarantees() {
  return (
    <Section id="guarantees" title="Every publication is monitored over time" intro="Content is only useful if it stays online. Monitoring does not stop at publication.">
      <dl className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
        {guarantees.map((g) => (
          <div key={g.title} className="border-l-2 border-accent pl-5">
            <dt className="font-display text-2xl text-ink">{g.title}</dt>
            <dd className="mt-2 leading-relaxed text-muted">{g.text}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
