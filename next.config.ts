import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { VISION_FILES, VISION_PATH } from "./src/lab/vision-files";

const withNextIntl = createNextIntlPlugin();
const isDev = process.env.NODE_ENV === "development";

/**
 * As páginas são estáticas, então não há nonce: scripts inline do Next ficam
 * liberados e todo o resto é fechado na origem, no Turnstile, no Recibo Livre
 * e no contador de visitas do Cloudflare. O `wasm-unsafe-eval` só deixa compilar
 * WebAssembly: é o que roda os modelos de rosto e mão do Lab.
 */
/** Safari antigo não entende que o `'self'` vale também para WebSocket. */
const socketHost = process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https:") ? ` wss://${new URL(process.env.NEXT_PUBLIC_SITE_URL).host}` : "";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://challenges.cloudflare.com https://static.cloudflareinsights.com/beacon.min.js${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  // O vídeo que a pessoa escolhe na câmera do tempo abre no próprio aparelho.
  "media-src 'self' blob:",
  "font-src 'self'",
  `connect-src 'self'${socketHost} https://challenges.cloudflare.com https://cloudflareinsights.com${isDev ? " ws:" : ""}`,
  "frame-src https://challenges.cloudflare.com https://dollyzn.github.io",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** O navegador busca os arquivos de visão daqui, e não de terceiros. São grandes demais para o repositório: vêm do pacote. */
const vision = join(process.cwd(), "public", VISION_PATH);
for (const file of VISION_FILES) {
  if (existsSync(join(vision, file))) continue;
  mkdirSync(vision, { recursive: true });
  copyFileSync(join(process.cwd(), "node_modules/@mediapipe/tasks-vision/wasm", file), join(vision, file));
}

/** Câmera, microfone e sensores são do Lab, e só depois de um clique. Vale para o site todo porque a troca de página não troca os cabeçalhos. */
const permissions = ["camera", "microphone", "geolocation", "accelerometer", "gyroscope"].map((sense) => `${sense}=(self)`).join(", ");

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
        { key: "Permissions-Policy", value: permissions },
      ],
    },
    { source: `${VISION_PATH}/:file`, headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    { source: "/lab/modelos/:file", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
  ],
};

export default withNextIntl(nextConfig);
