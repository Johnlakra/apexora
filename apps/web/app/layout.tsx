import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { getSite } from "@/lib/api";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Motion from "@/components/Motion";
import WhatsAppFloat from "@/components/WhatsAppFloat";

// Self-hosted (SIL Open Font License) so builds never depend on Google Fonts being reachable.
const cormorant = localFont({
  src: [
    { path: "./fonts/cormorant-garamond-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/cormorant-garamond-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "./fonts/cormorant-garamond-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/cormorant-garamond-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-cormorant", display: "swap",
});
const lato = localFont({
  src: [
    { path: "./fonts/lato-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/lato-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-lato", display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  const seo = site?.settings.seo;
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    title: { default: seo?.default_title ?? "Apexora Holidays", template: "%s · Apexora Holidays" },
    description: seo?.default_description,
    openGraph: { type: "website", siteName: "Apexora Holidays", images: ["/img/dest-europe-1000.webp"] },
  };
}
export const viewport: Viewport = { themeColor: "#000E25" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const site = await getSite();
  return (
    // suppressHydrationWarning (attributes of these two tags only): browser extensions such as
    // ColorZilla or Grammarly inject attributes onto <html>/<body> before React hydrates.
    <html lang="en-IN" className={`${cormorant.variable} ${lato.variable}`} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-gold focus:px-4 focus:py-2">Skip to content</a>
        <Header site={site} />
        <main id="main">{children}</main>
        <Footer site={site} />
        <WhatsAppFloat number={site?.settings.contact.whatsapp} text={site?.settings.contact.whatsapp_text} />
        <Motion />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org", "@type": "TravelAgency", name: site?.settings.company.name ?? "Apexora Holidays",
          telephone: site?.settings.contact.phone || undefined, email: site?.settings.contact.email || undefined,
          address: site?.settings.contact.address || undefined, url: process.env.NEXT_PUBLIC_SITE_URL,
        }) }} />
      </body>
    </html>
  );
}
