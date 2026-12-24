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
    "/experiencia": { en: "/experience" },
    "/tecnologias": { en: "/technologies" },
    "/mira": { en: "/aim" },
    "/contato": { en: "/contact" },
    "/colofao": { en: "/colophon" },
  },
});

export type AppLocale = (typeof routing.locales)[number];
export type AppPath = keyof typeof routing.pathnames;
