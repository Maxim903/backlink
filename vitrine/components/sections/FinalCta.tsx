import { contact, hero, mailto, site } from "@/data/site";

export default function FinalCta() {
  return (
    <section id="contact-annonceur" aria-labelledby="contact-titre" className="scroll-mt-20 border-t border-line bg-[radial-gradient(60%_80%_at_80%_100%,rgba(139,92,246,.22),transparent),radial-gradient(50%_70%_at_10%_0%,rgba(61,224,255,.12),transparent)]">
      <div className="mx-auto max-w-7xl px-6 py-28 md:px-10 lg:py-36">
        <h2 id="contact-titre" className="max-w-[18ch] font-display text-5xl leading-[1.05] text-ink md:text-6xl">{contact.advertiser.title}</h2>
        <p className="mt-6 max-w-[58ch] text-lg leading-relaxed text-muted">{contact.advertiser.text}</p>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <a href={mailto(contact.advertiser.subject)} className="rounded-full bg-cyan px-6 py-3.5 font-medium text-night transition-colors hover:bg-white">
            {contact.advertiser.label}
          </a>
          <a href={hero.secondary.href} className="rounded-full border border-violet-soft/70 px-6 py-3.5 font-medium text-ink transition-colors hover:bg-violet/25">
            {hero.secondary.label}
          </a>
        </div>
        <p className="mt-8 text-muted">Ou directement : <a className="text-ink underline underline-offset-4 hover:text-cyan" href={`mailto:${site.email}`}>{site.email}</a></p>
      </div>
    </section>
  );
}
