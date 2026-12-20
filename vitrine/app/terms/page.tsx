import type { Metadata } from "next";
import LegalPage from "@/components/sections/LegalPage";
import { site } from "@/data/site";

export const metadata: Metadata = { title: "Terms of service", alternates: { canonical: "/terms" } };

// Template to adapt with a professional: bracketed fields must be completed before taking payments.
export default function Terms() {
  return (
    <LegalPage title="Terms of service">
      <section><h2>1. Who we are</h2><p>{site.name} is operated by [Full name or company name, legal form, registered address, registration number] (the &quot;Provider&quot;). Contact: {site.email}.</p></section>
      <section><h2>2. Services</h2><p>The Provider selects third-party websites and arranges the publication of editorial content on them for its clients: editorial updates (a mention and a link added to an existing article), guest posts and sponsored articles. These terms apply to every order placed through this website or by email.</p></section>
      <section><h2>3. Orders and quotes</h2><p>The order form is a request, not a binding order. The Provider replies with a selection of websites, formats and an exact price (the &quot;Quote&quot;). The order becomes binding once the client pays the Quote through the payment link sent by the Provider.</p></section>
      <section><h2>4. Prices and payment</h2><p>Prices are in US dollars, [excluding / including] applicable taxes. Payment is made online through Stripe (card, Apple Pay, Google Pay). The Provider does not store any card details. An invoice is issued for every payment. Work starts once the payment is received.</p></section>
      <section><h2>5. Delivery</h2><p>Indicative turnaround times are given in the Quote. Each publisher keeps editorial control and may request changes to the content. The Provider sends the client the URL of each published piece of content.</p></section>
      <section><h2>6. Content and compliance</h2><p>Content must be lawful, accurate and useful to readers. Sponsored content is labeled as such where the law or search engine guidelines require it, and links are qualified accordingly (for example rel=&quot;sponsored&quot;). The Provider may refuse content that is misleading, unlawful or on prohibited topics, and refund the related amount.</p></section>
      <section><h2>7. Guarantee</h2><p>Each piece of content is guaranteed online for 12 months from publication. If it is removed or substantially changed during this period, the Provider replaces it with an equivalent placement or refunds it pro rata. No guarantee is given on search rankings or traffic, which depend on factors outside the Provider&apos;s control.</p></section>
      <section><h2>8. Cancellation and refunds</h2><p>The client may cancel an order free of charge until the content is submitted to the publisher. After that, work already done is due. If a placement cannot be delivered, it is replaced or refunded. [Add the withdrawal rights that apply to consumers, if you accept orders from individuals.]</p></section>
      <section><h2>9. Liability</h2><p>The Provider&apos;s total liability for an order is limited to the amount paid for that order.</p></section>
      <section><h2>10. Personal data</h2><p>Order data is processed as described in our <a href="/privacy">privacy policy</a>.</p></section>
      <section><h2>11. Governing law</h2><p>These terms are governed by [French] law. Any dispute will be brought before the courts of [city], unless mandatory consumer rules provide otherwise.</p></section>
      <p>Last updated: [date].</p>
    </LegalPage>
  );
}
