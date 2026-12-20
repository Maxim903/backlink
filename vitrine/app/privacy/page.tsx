import type { Metadata } from "next";
import LegalPage from "@/components/sections/LegalPage";
import { site } from "@/data/site";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <section><h2>Data we collect</h2><p>This website sets no tracking or analytics cookies. The only personal data we receive is what you send us by email ({site.email}).</p></section>
      <section><h2>How we use it</h2><p>Your messages are used only to answer your request and manage our business relationship. They are never sold or shared.</p></section>
      <section><h2>Retention</h2><p>Three years after our last exchange, unless a longer period is required by law (invoices).</p></section>
      <section><h2>Your rights</h2><p>You can ask to access, correct or delete your data by writing to {site.email}. You may also contact your local data protection authority.</p></section>
      <p>Data controller: [Full name or company name, address] (to complete).</p>
    </LegalPage>
  );
}
