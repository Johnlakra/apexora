import "server-only";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { isProductionDeploy, siteUrl } from "./site-url";

/** Public origin for share links and the printed website address. */
export async function siteOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL || isProductionDeploy()) return siteUrl();
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
}

/** WhatsApp QR as a data URL (inline, so image export never needs to fetch it). */
export function whatsappQr(url: string): Promise<string> {
  return QRCode.toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: "M", color: { dark: "#0A1F44", light: "#FBF7EE" } });
}
