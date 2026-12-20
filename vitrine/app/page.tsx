import Header from "@/components/sections/Header";
import Hero from "@/components/sections/Hero";
import StatsSection from "@/components/sections/StatsSection";
import HowItWorks from "@/components/sections/HowItWorks";
import CatalogSection from "@/components/sections/CatalogSection";
import Guarantees from "@/components/sections/Guarantees";
import Publishers from "@/components/sections/Publishers";
import Transparency from "@/components/sections/Transparency";
import Testimonials from "@/components/sections/Testimonials";
import Faq from "@/components/sections/Faq";
import FinalCta from "@/components/sections/FinalCta";
import Footer from "@/components/sections/Footer";

// Page d'accueil entièrement rendue côté serveur (page statique) ; seuls la scène 3D, les filtres
// du catalogue et les animations s'exécutent dans le navigateur.
export default function Home() {
  return (
    <>
      <Header />
      <main id="contenu">
        <Hero />
        <StatsSection />
        <HowItWorks />
        <CatalogSection />
        <Guarantees />
        <Publishers />
        <Transparency />
        <Testimonials />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}
