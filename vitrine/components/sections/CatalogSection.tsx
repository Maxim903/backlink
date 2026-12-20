import SiteCatalog from "../SiteCatalog";
import Section from "./Section";

export default function CatalogSection() {
  return (
    <Section id="catalog" tone="mist" title="The website catalog" intro="Each listing shows the niche, audience, traffic, accepted formats and their price. The websites below are examples: the full catalog is open to registered advertisers.">
      <SiteCatalog />
    </Section>
  );
}
