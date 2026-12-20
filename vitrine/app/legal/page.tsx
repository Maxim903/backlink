import type { Metadata } from "next";
import LegalPage from "@/components/sections/LegalPage";
import { site } from "@/data/site";

export const metadata: Metadata = { title: "Legal notice", alternates: { canonical: "/legal" } };

// TO COMPLETE before launch: the bracketed fields identify the company operating the site.
export default function Legal() {
  return (
    <LegalPage title="Legal notice">
      <section><h2>Website operator</h2><p>[Full name or company name], [legal form], [registered address], [company registration number]. Contact: <a href={`mailto:${site.email}`}>{site.email}</a>.</p></section>
      <section><h2>Publication director</h2><p>[Full name].</p></section>
      <section><h2>Hosting</h2><p>Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, United States.</p></section>
      <section><h2>Intellectual property</h2><p>The text, logo and graphics on this website belong to {site.name}, unless stated otherwise.</p></section>
    </LegalPage>
  );
}
