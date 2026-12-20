// Shared section layout: heading on the left (kept in view while reading on large screens),
// content on the right, like the side headings of a magazine.
export default function Section({ id, title, intro, children, tone = "paper" }: {
  id: string;
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
  tone?: "paper" | "mist";
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`scroll-mt-20 ${tone === "mist" ? "bg-mist" : "bg-paper"}`}>
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-24 md:px-10 lg:grid-cols-12 lg:gap-12 lg:py-32">
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-28">
            <h2 id={`${id}-title`} className="font-display text-4xl leading-[1.08] text-ink md:text-5xl">{title}</h2>
            {intro && <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">{intro}</p>}
          </div>
        </div>
        <div className="lg:col-span-8">{children}</div>
      </div>
    </section>
  );
}
