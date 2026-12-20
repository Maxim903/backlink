import Section from "./Section";
import { transparency } from "@/data/site";

export default function Transparency() {
  return (
    <Section id="transparency" title={transparency.title} intro={transparency.intro}>
      <ul className="space-y-10">
        {transparency.points.map((p) => (
          <li key={p.title} className="grid gap-3 sm:grid-cols-[2.5rem_1fr]">
            <svg viewBox="0 0 24 24" className="mt-1 h-7 w-7 text-accent" aria-hidden="true" focusable="false">
              <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div>
              <h3 className="font-display text-2xl text-ink">{p.title}</h3>
              <p className="mt-2 max-w-[60ch] leading-relaxed text-muted">{p.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
