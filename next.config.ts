import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  // Elke pagina hoort bij een ingelogde gebruiker en wordt per verzoek
  // opgebouwd; Cache Components staat daarom bewust uit.
  poweredByHeader: false,
  // Het Word-basissjabloon wordt tijdens het genereren van schijf gelezen.
  outputFileTracingIncludes: {
    "/dossiers/[id]/word/download": ["./src/lib/word/skeleton/**/*"],
  },
  // Client data sheets worden via een server action geupload (max. 4 MB;
  // Vercel staat maximaal 4,5 MB per verzoek toe).
  experimental: {
    serverActions: { bodySizeLimit: "4.2mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
