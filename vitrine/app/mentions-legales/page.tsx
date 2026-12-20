import type { Metadata } from "next";
import LegalPage from "@/components/sections/LegalPage";
import { site } from "@/data/site";

export const metadata: Metadata = { title: "Mentions légales", alternates: { canonical: "/mentions-legales" } };

// À COMPLÉTER avant la mise en ligne : les mentions entre crochets sont obligatoires (loi pour la confiance dans l'économie numérique).
export default function MentionsLegales() {
  return (
    <LegalPage title="Mentions légales">
      <section><h2>Éditeur du site</h2><p>[Nom et prénom ou raison sociale], [statut : micro-entreprise, SASU…], [adresse], SIREN [numéro]. Contact : <a className="text-ink underline" href={`mailto:${site.email}`}>{site.email}</a>.</p></section>
      <section><h2>Directeur de la publication</h2><p>[Nom et prénom].</p></section>
      <section><h2>Hébergement</h2><p>Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis.</p></section>
      <section><h2>Propriété intellectuelle</h2><p>Les textes, le logo et les éléments graphiques de ce site appartiennent à {site.name}, sauf mention contraire.</p></section>
    </LegalPage>
  );
}
