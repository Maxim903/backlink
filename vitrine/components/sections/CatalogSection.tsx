import SiteCatalog from "../SiteCatalog";
import Section from "./Section";

export default function CatalogSection() {
  return (
    <Section id="catalogue" tone="deep" title="Le catalogue des sites" intro="Chaque fiche indique la thématique, l'audience, le trafic, les formats acceptés et leur prix. Les sites ci-dessous sont des exemples : le catalogue complet est ouvert aux annonceurs inscrits.">
      <SiteCatalog />
    </Section>
  );
}
