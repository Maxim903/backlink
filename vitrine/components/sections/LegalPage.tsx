import Link from "next/link";
import Footer from "./Footer";
import Logo from "./Logo";
import { site } from "@/data/site";

export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <header className="mx-auto flex max-w-3xl items-center px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5 text-ink"><Logo className="h-6 w-10" /><span className="font-display text-2xl">{site.name}</span></Link>
      </header>
      <main id="content" className="mx-auto max-w-3xl px-6 pb-24 pt-10">
        <h1 className="font-display text-5xl text-ink">{title}</h1>
        <div className="mt-10 space-y-8 leading-relaxed text-muted [&_h2]:font-display [&_h2]:text-2xl [&_h2]:text-ink [&_a]:text-accent [&_a]:underline">{children}</div>
      </main>
      <Footer />
    </>
  );
}
