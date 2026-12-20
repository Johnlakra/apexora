import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import Providers from "./providers";

const cormorant = localFont({ src: "./fonts/cormorant-garamond-latin-600-normal.woff2", variable: "--font-cormorant", weight: "600" });
const lato = localFont({ src: [{ path: "./fonts/lato-latin-400-normal.woff2", weight: "400" }, { path: "./fonts/lato-latin-700-normal.woff2", weight: "700" }], variable: "--font-lato" });

export const metadata: Metadata = { title: { default: "Apexora ERP", template: "%s · Apexora ERP" }, robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN" className={`${cormorant.variable} ${lato.variable}`} suppressHydrationWarning><body suppressHydrationWarning><Providers>{children}</Providers></body></html>;
}
