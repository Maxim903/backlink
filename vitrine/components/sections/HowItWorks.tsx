import Reveal from "../Reveal";
import Section from "./Section";
import { formats, steps } from "@/data/site";

// How it works: three truly successive steps, hence the numbering.
export default function HowItWorks() {
  return (
    <Section id="how-it-works" title="A campaign in three steps" intro="You choose where and how you appear, we handle the rest, and you track everything in one place.">
      <Reveal>
        <ol className="space-y-14">
          {steps.map((s, i) => (
            <li key={s.title} data-reveal className="grid gap-4 sm:grid-cols-[5rem_1fr]">
              <span className="font-display text-6xl leading-none text-accent" aria-hidden="true">{i + 1}</span>
              <div>
                <h3 className="font-display text-3xl text-ink">{s.title}</h3>
                <p className="mt-3 max-w-[60ch] text-lg leading-relaxed text-muted">{s.text}</p>
                {i === 0 && (
                  <div className="mt-8">
                    <p className="text-ink">Three formats, from the most natural to the most visible:</p>
                    <ul className="mt-4 space-y-5 border-l-2 border-violet-bright/50 pl-6">
                      {formats.map((f) => (
                        <li key={f.id}>
                          <h4 className="text-lg font-medium text-ink">{f.name}</h4>
                          <p className="mt-1 max-w-[58ch] leading-relaxed text-muted">{f.text}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Reveal>
    </Section>
  );
}
