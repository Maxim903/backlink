import type { Metadata } from "next";
import LegalPage from "@/components/sections/LegalPage";
import { site } from "@/data/site";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <section><h2>Data we collect</h2><p>This website sets no tracking or analytics cookies. We receive only the personal data you send us: by email ({site.email}) or through the order form (name, email, company, website and the details of your request). Payments are handled by Stripe, which processes your payment details under its own privacy policy; we never see or store your card details.</p></section>
      <section><h2>How we use it</h2><p>Your data is used only to answer your request, prepare your quote, deliver your order, invoice it and manage our business relationship. It is never sold. It is shared only with the service providers we need for this (hosting, email delivery, payment by Stripe) and, for the content to be published, with the publishers of the selected websites.</p></section>
      <section><h2>Retention</h2><p>Three years after our last exchange, unless a longer period is required by law (invoices).</p></section>
      <section><h2>Your rights</h2><p>You can ask to access, correct or delete your data by writing to {site.email}. You may also contact your local data protection authority.</p></section>
      <p>Data controller: [Full name or company name, address] (to complete).</p>
    </LegalPage>
  );
}
