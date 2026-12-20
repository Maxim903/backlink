import type { Metadata } from "next";
import LegalPage from "@/components/sections/LegalPage";
import { site } from "@/data/site";

export const metadata: Metadata = { title: "Payment received", robots: { index: false } };

// Stripe redirects here after a successful payment.
export default function PaymentComplete() {
  return (
    <LegalPage title="Thank you, your payment is confirmed">
      <p>Your order is confirmed and work on your placements starts now. Your receipt and invoice are sent to your email address by Stripe.</p>
      <p>We will email you the link of each piece of content as soon as it is published. Any question: <a href={`mailto:${site.email}`}>{site.email}</a>.</p>
      <p><a href="/">Back to the homepage</a></p>
    </LegalPage>
  );
}
