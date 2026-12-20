// Mise en page commune des sections : titre à gauche (resté visible pendant la lecture sur grand écran),
// contenu à droite, comme les intertitres en marge d'un magazine.
export default function Section({ id, title, intro, children, tone = "night" }: {
  id: string;
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
  tone?: "night" | "deep";
}) {
  return (
    <section id={id} aria-labelledby={`${id}-titre`} className={`scroll-mt-20 ${tone === "deep" ? "bg-night-deep" : ""}`}>
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-24 md:px-10 lg:grid-cols-12 lg:gap-12 lg:py-32">
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-28">
            <h2 id={`${id}-titre`} className="font-display text-4xl leading-[1.08] text-ink md:text-5xl">{title}</h2>
            {intro && <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">{intro}</p>}
          </div>
        </div>
        <div className="lg:col-span-8">{children}</div>
      </div>
    </section>
  );
}
