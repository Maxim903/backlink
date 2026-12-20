import Link from "next/link";
import Logo from "./Logo";
import { site } from "@/data/site";

export default function Footer() {
  return (
    <footer className="on-dark border-t border-white/10 bg-navy">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-6 py-12 md:flex-row md:items-start md:justify-between md:px-10">
        <div className="max-w-sm">
          <p className="flex items-center gap-2.5 text-white"><Logo dark className="h-5 w-9" /><span className="font-display text-xl">{site.name}</span></p>
          <p className="mt-3 text-sm leading-relaxed text-navy-muted">{site.promise}</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-3 text-sm">
          <a className="text-navy-muted hover:text-white" href="/#how-it-works">How it works</a>
          <a className="text-navy-muted hover:text-white" href="/#offer">What we place</a>
          <a className="text-navy-muted hover:text-white" href="/#publishers">Publishers</a>
          <a className="text-navy-muted hover:text-white" href="/#transparency">Transparency</a>
          <Link className="text-navy-muted hover:text-white" href="/order">Place an order</Link>
          <Link className="text-navy-muted hover:text-white" href="/terms">Terms of service</Link>
          <Link className="text-navy-muted hover:text-white" href="/legal">Legal notice</Link>
          <Link className="text-navy-muted hover:text-white" href="/privacy">Privacy policy</Link>
        </nav>
      </div>
      <p className="mx-auto max-w-7xl px-6 pb-10 text-sm text-navy-muted md:px-10">© {new Date().getFullYear()} {site.name}. <a className="hover:text-white" href={`mailto:${site.email}`}>{site.email}</a></p>
    </footer>
  );
}
