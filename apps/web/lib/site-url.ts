// Public site origin for metadata, sitemap, robots and share links.
// Production must set NEXT_PUBLIC_SITE_URL — a silent localhost fallback would put localhost links in the
// sitemap, OpenGraph tags and WhatsApp shares, so the build fails loudly instead.
const DEV_ORIGIN = "http://localhost:3000";

export function isProductionDeploy(): boolean {
  return process.env.NODE_ENV === "production" &&
    (process.env.VERCEL_ENV === "production" || process.env.APP_ENV === "production");
}

export function siteUrl(): string {
  const v = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (v) return v.replace(/\/+$/, "");
  if (isProductionDeploy()) {
    throw new Error("NEXT_PUBLIC_SITE_URL is not set. Set it to the public website address (e.g. https://apexoraholidays.com) in the Vercel project settings.");
  }
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return DEV_ORIGIN;
}
