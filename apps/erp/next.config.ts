import type { NextConfig } from "next";

// The ERP talks to the API through /backend/* so the session cookie is first-party on the ERP domain.
const API = process.env.API_URL ?? "http://localhost:8000";

const config: NextConfig = {
  transpilePackages: ["@apexora/shared"],
  async rewrites() {
    return [{ source: "/backend/:path*", destination: `${API}/:path*` }];
  },
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "X-Frame-Options", value: "DENY" }] }];
  },
};
export default config;
