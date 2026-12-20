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

// Homepage fully server-rendered (static page); only the 3D scene, the catalog filters
// and the animations run in the browser.
export default function Home() {
  return (
    <>
      <Header />
      <main id="content">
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
