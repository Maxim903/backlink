import type { Metadata } from "next";
import LegalPage from "@/components/sections/LegalPage";
import { site } from "@/data/site";

export const metadata: Metadata = { title: "Politique de confidentialité", alternates: { canonical: "/confidentialite" } };

export default function Confidentialite() {
  return (
    <LegalPage title="Politique de confidentialité">
      <section><h2>Données collectées</h2><p>Ce site ne dépose aucun cookie de suivi ni de mesure d&apos;audience. Les seules données reçues sont celles que vous nous envoyez par email ({site.email}).</p></section>
      <section><h2>Utilisation</h2><p>Vos messages servent uniquement à répondre à votre demande et à suivre notre relation commerciale. Ils ne sont ni vendus ni cédés.</p></section>
      <section><h2>Durée de conservation</h2><p>Trois ans après le dernier échange, sauf obligation légale de conservation plus longue (factures).</p></section>
      <section><h2>Vos droits</h2><p>Vous pouvez demander l&apos;accès, la rectification ou la suppression de vos données en écrivant à {site.email}. Vous pouvez aussi saisir la CNIL (cnil.fr).</p></section>
      <p>Responsable du traitement : [Nom ou raison sociale, adresse] (à compléter).</p>
    </LegalPage>
  );
}
