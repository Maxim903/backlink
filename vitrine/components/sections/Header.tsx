import Link from "next/link";
import Logo from "./Logo";
import { hero, site } from "@/data/site";

const NAV = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#offer", label: "What we place" },
  { href: "/#publishers", label: "Publishers" },
  { href: "/#faq", label: "FAQ" },
];

export default function Header() {
  return (
    <header className="absolute inset-x-0 top-0 z-30">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-5 md:px-10">
        <Link href="/" className="flex items-center gap-2.5 text-ink" aria-label={`${site.name}, home`}>
          <Logo className="h-6 w-10" />
          <span className="font-display text-2xl tracking-tight">{site.name}</span>
        </Link>
        <nav aria-label="Main navigation" className="hidden items-center gap-7 text-sm md:flex">
          {NAV.map((n) => <a key={n.href} href={n.href} className="text-muted transition-colors hover:text-ink">{n.label}</a>)}
        </nav>
        <a href={hero.primary.href} className="rounded-full border border-ink/25 bg-surface/70 px-4 py-2 text-sm text-ink transition-colors hover:border-accent hover:text-accent">
          {hero.primary.label}
        </a>
      </div>
    </header>
  );
}
