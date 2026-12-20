import type { Metadata, Viewport } from "next";
import { Newsreader, Schibsted_Grotesk } from "next/font/google";
import SmoothScroll from "@/components/SmoothScroll";
import { site } from "@/data/site";
import "./globals.css";

// Polices auto-hébergées par Next.js (aucune requête vers Google au chargement de la page).
const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader", display: "swap", style: ["normal"], weight: ["400"] });
const schibsted = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-schibsted", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} : partenariats éditoriaux et contenus sponsorisés`, template: `%s | ${site.name}` },
  description: site.description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "/",
    siteName: site.name,
    title: `${site.name} : partenariats éditoriaux et contenus sponsorisés`,
    description: site.promise,
  },
  twitter: { card: "summary_large_image", title: site.fullName, description: site.promise },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#0B1020", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const org = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.name,
    url: site.url,
    email: site.email,
    description: site.description,
    logo: `${site.url}/icon.svg`,
  };
  return (
    <html lang="fr" className={`${newsreader.variable} ${schibsted.variable}`}>
      <body className="bg-night text-ink">
        <a href="#contenu" className="sr-only z-50 rounded bg-cyan px-4 py-2 text-night focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
          Aller au contenu
        </a>
        {children}
        <SmoothScroll />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(org).replace(/</g, "\\u003c") }} />
      </body>
    </html>
  );
}
