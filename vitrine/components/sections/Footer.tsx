import Link from "next/link";
import Logo from "./Logo";
import { site } from "@/data/site";

export default function Footer() {
  return (
    <footer className="border-t border-line bg-night-deep">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-6 py-12 md:flex-row md:items-start md:justify-between md:px-10">
        <div className="max-w-sm">
          <p className="flex items-center gap-2.5 text-ink"><Logo className="h-5 w-9" /><span className="font-display text-xl">{site.name}</span></p>
          <p className="mt-3 text-sm leading-relaxed text-muted">{site.promise}</p>
        </div>
        <nav aria-label="Pied de page" className="grid grid-cols-2 gap-x-12 gap-y-3 text-sm">
          <a className="text-muted hover:text-ink" href="/#fonctionnement">Fonctionnement</a>
          <a className="text-muted hover:text-ink" href="/#catalogue">Catalogue</a>
          <a className="text-muted hover:text-ink" href="/#editeurs">Éditeurs</a>
          <a className="text-muted hover:text-ink" href="/#transparence">Transparence</a>
          <Link className="text-muted hover:text-ink" href="/mentions-legales">Mentions légales</Link>
          <Link className="text-muted hover:text-ink" href="/confidentialite">Confidentialité</Link>
        </nav>
      </div>
      <p className="mx-auto max-w-7xl px-6 pb-10 text-sm text-muted md:px-10">© {new Date().getFullYear()} {site.name}. <a className="hover:text-ink" href={`mailto:${site.email}`}>{site.email}</a></p>
    </footer>
  );
}
