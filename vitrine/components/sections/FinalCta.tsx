import { contact, hero, mailto, site } from "@/data/site";

// The only dark band of the page: it closes the page on the brand navy.
export default function FinalCta() {
  return (
    <section id="contact" aria-labelledby="contact-title" className="on-dark scroll-mt-20 bg-navy bg-[radial-gradient(60%_80%_at_85%_100%,rgba(139,92,246,.28),transparent),radial-gradient(50%_70%_at_10%_0%,rgba(61,224,255,.14),transparent)]">
      <div className="mx-auto max-w-7xl px-6 py-28 md:px-10 lg:py-36">
        <h2 id="contact-title" className="max-w-[18ch] font-display text-5xl leading-[1.05] text-white md:text-6xl">{contact.advertiser.title}</h2>
        <p className="mt-6 max-w-[58ch] text-lg leading-relaxed text-navy-muted">{contact.advertiser.text}</p>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <a href={mailto(contact.advertiser.subject)} className="rounded-full bg-accent-bright px-6 py-3.5 font-medium text-navy transition-colors hover:bg-white">
            {contact.advertiser.label}
          </a>
          <a href={hero.secondary.href} className="rounded-full border border-white/40 px-6 py-3.5 font-medium text-white transition-colors hover:bg-white/10">
            {hero.secondary.label}
          </a>
        </div>
        <p className="mt-8 text-navy-muted">Or directly: <a className="text-white underline underline-offset-4 hover:text-accent-bright" href={`mailto:${site.email}`}>{site.email}</a></p>
      </div>
    </section>
  );
}
