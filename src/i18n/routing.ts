import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["pt", "en"],
  defaultLocale: "pt",
  localePrefix: "as-needed",
  pathnames: {
    "/": "/",
    "/sobre": { en: "/about" },
    "/react-menu": "/react-menu",
    "/recibo-livre": "/recibo-livre",
    "/robos": { en: "/robots" },
    "/github": "/github",
    "/experiencia": { en: "/experience" },
    "/tecnologias": { en: "/technologies" },
    "/mira": { en: "/aim" },
    "/mira/como-foi-feito": { en: "/aim/making-of" },
    "/contato": { en: "/contact" },
    "/colofao": { en: "/colophon" },
    "/lab": "/lab",
    "/lab/janela": { en: "/lab/window" },
    "/lab/maestro": { en: "/lab/conductor" },
    "/lab/cor-do-mundo": { en: "/lab/world-colour" },
    "/lab/liquido": { en: "/lab/liquid" },
    "/lab/sopro": { en: "/lab/breath" },
    "/lab/outro-lado-do-mundo": { en: "/lab/other-side" },
    "/lab/duas-janelas": { en: "/lab/two-windows" },
    "/lab/digital-do-teclado": { en: "/lab/typing-print" },
    "/lab/nao-pisque": { en: "/lab/dont-blink" },
    "/lab/camera-do-tempo": { en: "/lab/time-camera" },
    "/lab/teatro-de-sombras": { en: "/lab/shadow-theatre" },
    "/lab/banda-de-uma-voz": { en: "/lab/one-voice-band" },
    "/lab/assobio": { en: "/lab/whistle" },
    "/lab/cofre": { en: "/lab/safe" },
    "/lab/ceu-de-agora": { en: "/lab/sky-now" },
    "/lab/letras-com-peso": { en: "/lab/heavy-letters" },
    "/lab/da-sala-a-pista": { en: "/lab/from-room-to-dancefloor" },
    "/lab/piano-que-responde": { en: "/lab/piano-that-answers" },
    "/lab/cabine": { en: "/lab/dj-booth" },
  },
});

export type AppLocale = (typeof routing.locales)[number];
export type AppPath = keyof typeof routing.pathnames;
