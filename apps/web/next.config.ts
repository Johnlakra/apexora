import type { NextConfig } from "next";
import { OPTIMIZED_IMAGE_HOSTS } from "./lib/image-hosts";

const config: NextConfig = {
  transpilePackages: ["@apexora/shared"],
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: OPTIMIZED_IMAGE_HOSTS.map((h) => ({ ...h })),
  },
  async headers() {
    return [{ source: "/print/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] }];
  },
};
export default config;
