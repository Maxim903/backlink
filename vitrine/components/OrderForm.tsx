"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { formats, offer, order, site } from "@/data/site";

const input =
  "mt-1.5 w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";
const label = "block text-sm font-medium text-ink";
const hint = "mt-1 text-sm text-muted";

type State = { kind: "idle" } | { kind: "sending" } | { kind: "error"; message: string } | { kind: "done"; ref?: string; confirmed: boolean };

export default function OrderForm() {
  const [state, setState] = useState<State>({ kind: "idle" });
  const startedAt = useRef(Date.now());

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const chosen = f.getAll("formats").map(String);
    if (!chosen.length) return setState({ kind: "error", message: "Please choose at least one format." });
    setState({ kind: "sending" });
    const payload = {
      name: f.get("name"), email: f.get("email"), company: f.get("company"),
      website: f.get("website"), targetUrls: f.get("targetUrls"),
      niche: f.get("niche"), market: f.get("market"),
      formats: chosen, quantity: Number(f.get("quantity")), budget: f.get("budget"),
      anchors: f.get("anchors"), message: f.get("message"),
      terms: f.get("terms") === "on", fax: f.get("fax"), startedAt: startedAt.current,
    };
    try {
      const res = await fetch("/api/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) return setState({ kind: "error", message: j.error ?? `Something went wrong. Please email us at ${site.email}.` });
      setState({ kind: "done", ref: j.ref, confirmed: !!j.confirmed });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setState({ kind: "error", message: `Connection problem. Please try again or email us at ${site.email}.` });
    }
  }

  if (state.kind === "done") {
    return (
      <div role="status" className="rounded-2xl bg-surface p-8 ring-1 ring-line">
        <p className="font-display text-3xl text-ink">Thank you, your request is on its way.</p>
        <p className="mt-4 leading-relaxed text-muted">
          {state.ref && <>Your reference: <b className="text-ink">{state.ref}</b>. </>}
          Within two business days, you will receive your tailored selection with exact prices and a secure payment link.
          Nothing is charged before you approve it.
          {state.confirmed ? " A confirmation has been sent to your email address." : ""}
        </p>
        <Link href="/" className="mt-6 inline-block rounded-full border border-line px-5 py-2.5 text-ink hover:border-accent hover:text-accent">Back to the homepage</Link>
      </div>
    );
  }

  const sending = state.kind === "sending";
  return (
    <form onSubmit={submit} noValidate={false} className="space-y-10 rounded-2xl bg-surface p-6 ring-1 ring-line md:p-8">
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 font-display text-2xl text-ink">About you</legend>
        <div><label className={label} htmlFor="name">Full name *</label><input className={input} id="name" name="name" required autoComplete="name" maxLength={120} /></div>
        <div><label className={label} htmlFor="email">Work email *</label><input className={input} id="email" name="email" type="email" required autoComplete="email" maxLength={200} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="company">Company</label><input className={input} id="company" name="company" autoComplete="organization" maxLength={160} /></div>
      </fieldset>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 font-display text-2xl text-ink">What you want to promote</legend>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="website">Your website *</label>
          <input className={input} id="website" name="website" required inputMode="url" placeholder="example.com" maxLength={300} />
        </div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="targetUrls">Pages to promote</label>
          <textarea className={input} id="targetUrls" name="targetUrls" rows={3} maxLength={2000} placeholder="One URL per line" />
        </div>
        <div>
          <label className={label} htmlFor="niche">Niche *</label>
          <select className={input} id="niche" name="niche" required defaultValue="">
            <option value="" disabled>Choose a niche</option>
            {offer.niches.map((n) => <option key={n}>{n}</option>)}
            <option>Other</option>
          </select>
        </div>
        <div>
          <label className={label} htmlFor="market">Target market and language</label>
          <input className={input} id="market" name="market" maxLength={160} placeholder="e.g. United States, English" />
        </div>
      </fieldset>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 font-display text-2xl text-ink">Your order</legend>
        <div className="sm:col-span-2">
          <p className={label} id="formats-label">Formats *</p>
          <div role="group" aria-labelledby="formats-label" className="mt-2 grid gap-3 sm:grid-cols-3">
            {formats.map((f) => (
              <label key={f.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3.5 has-[:checked]:border-accent has-[:checked]:bg-accent/5">
                <input type="checkbox" name="formats" value={f.id} className="mt-1 size-4 accent-[#0A6F8C]" />
                <span>
                  <span className="block font-medium text-ink">{f.name}</span>
                  <span className="text-sm text-muted">from ${offer.priceFrom[f.id]}</span>
                </span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <label className={label} htmlFor="quantity">Number of placements *</label>
          <input className={input} id="quantity" name="quantity" type="number" min={1} max={100} defaultValue={1} required />
        </div>
        <div>
          <label className={label} htmlFor="budget">Total budget</label>
          <select className={input} id="budget" name="budget" defaultValue="">
            <option value="">Choose a range</option>
            {order.budgets.map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="anchors">Anchor texts or keywords</label>
          <textarea className={input} id="anchors" name="anchors" rows={3} maxLength={2000} />
          <p className={hint}>Optional. We suggest natural anchors if you leave this empty.</p>
        </div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="message">Anything else?</label>
          <textarea className={input} id="message" name="message" rows={4} maxLength={4000} placeholder="Websites to avoid, deadlines, content you already have…" />
        </div>
      </fieldset>

      {/* Hidden from people; bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="fax">Fax</label><input id="fax" name="fax" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="space-y-5">
        <label className="flex items-start gap-3 text-sm text-muted">
          <input type="checkbox" name="terms" required className="mt-0.5 size-4 accent-[#0A6F8C]" />
          <span>I accept the <Link href="/terms" className="text-accent underline">terms of service</Link> and the <Link href="/privacy" className="text-accent underline">privacy policy</Link>. *</span>
        </label>
        <div aria-live="polite">
          {state.kind === "error" && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">{state.message}</p>}
        </div>
        <button type="submit" disabled={sending} className="rounded-full bg-accent px-6 py-3.5 font-medium text-white transition-colors hover:bg-ink disabled:opacity-60">
          {sending ? "Sending…" : "Send my request"}
        </button>
        <p className="text-sm text-muted">No payment now. You pay only after approving your selection.</p>
      </div>
    </form>
  );
}
