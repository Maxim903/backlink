import CountUp from "../CountUp";
import { stats } from "@/data/site";

// Chiffres clés : une bande continue, chaque chiffre suivi de sa phrase.
export default function StatsSection() {
  return (
    <section aria-label="Chiffres clés" className="border-y border-line bg-night-deep">
      <div className="mx-auto max-w-7xl px-6 py-14 md:px-10">
        <dl className="grid gap-y-10 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-line">
          {stats.items.map((s) => (
            <div key={s.label} className="flex flex-col-reverse gap-2 lg:px-8 lg:first:pl-0">
              <dt className="max-w-[24ch] text-muted">{s.label}</dt>
              <dd className="font-display text-5xl tabular-nums text-ink md:text-6xl">
                <CountUp value={s.value} suffix={s.suffix} />
              </dd>
            </div>
          ))}
        </dl>
        {stats.demo && <p className="mt-8 text-sm text-muted">Chiffres d&apos;exemple, remplacés par nos chiffres réels au lancement.</p>}
      </div>
    </section>
  );
}
