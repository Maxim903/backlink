import Section from "./Section";
import { guarantees } from "@/data/site";

export default function Guarantees() {
  return (
    <Section id="garanties" title="Chaque publication est suivie dans le temps" intro="Un contenu n'est utile que s'il reste en ligne. Le suivi ne s'arrête pas à la publication.">
      <dl className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
        {guarantees.map((g) => (
          <div key={g.title} className="border-l-2 border-cyan/70 pl-5">
            <dt className="font-display text-2xl text-ink">{g.title}</dt>
            <dd className="mt-2 leading-relaxed text-muted">{g.text}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
