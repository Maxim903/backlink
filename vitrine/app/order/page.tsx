import type { Metadata } from "next";
import Link from "next/link";
import Footer from "@/components/sections/Footer";
import Logo from "@/components/sections/Logo";
import OrderForm from "@/components/OrderForm";
import { order, site } from "@/data/site";

export const metadata: Metadata = {
  title: "Order editorial placements",
  description: "Request a tailored selection of websites for your guest posts, sponsored articles and editorial updates. Exact prices and secure payment after approval.",
  alternates: { canonical: "/order" },
};

export default function OrderPage() {
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center px-6 py-6 md:px-10">
        <Link href="/" className="flex items-center gap-2.5 text-ink"><Logo className="h-6 w-10" /><span className="font-display text-2xl">{site.name}</span></Link>
      </header>
      <main id="content" className="mx-auto grid max-w-6xl gap-12 px-6 pb-24 pt-8 md:px-10 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-10">
            <h1 className="font-display text-5xl leading-[1.05] text-ink">{order.title}</h1>
            <p className="mt-5 text-lg leading-relaxed text-muted">{order.intro}</p>
            <ol className="mt-8 space-y-5">
              {order.steps.map((s, i) => (
                <li key={s.title} className="flex gap-4">
                  <span className="font-display text-3xl leading-none text-accent" aria-hidden="true">{i + 1}</span>
                  <span><span className="block font-medium text-ink">{s.title}</span><span className="text-sm text-muted">{s.text}</span></span>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <div className="lg:col-span-8"><OrderForm /></div>
      </main>
      <Footer />
    </>
  );
}
