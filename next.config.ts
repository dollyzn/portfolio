import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();
const isDev = process.env.NODE_ENV === "development";

/**
 * As páginas são estáticas, então não há nonce: scripts inline do Next ficam
 * liberados e todo o resto é fechado na origem, no Turnstile, no Recibo Livre
 * e no contador de visitas do Cloudflare.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://static.cloudflareinsights.com/beacon.min.js${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' https://challenges.cloudflare.com https://cloudflareinsights.com${isDev ? " ws:" : ""}`,
  "frame-src https://challenges.cloudflare.com https://dollyzn.github.io",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Imagem mínima no Docker: só o server.js e o que ele usa.
  output: "standalone",
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
      ],
    },
  ],
};

export default withNextIntl(nextConfig);
