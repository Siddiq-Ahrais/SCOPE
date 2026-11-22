import type { NextConfig } from "next";

// TODO(argon): Configure security headers (CSP, CORS, HSTS, etc.) here when hardening security.
const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
