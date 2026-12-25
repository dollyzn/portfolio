import { routing, type AppLocale, type AppPath } from "@/i18n/routing";

export const SHARE_SIZE = { width: 1200, height: 630 };

const fileOf = (locale: AppLocale, path: AppPath) => `${locale}-${path.slice(1).replaceAll("/", "-") || "inicio"}.jpg`;

/** A imagem que aparece quando alguém manda o link da página. */
export const shareHref = (locale: AppLocale, path: AppPath) => `/share/${fileOf(locale, path)}`;

export const SHARES = routing.locales.flatMap((locale) => (Object.keys(routing.pathnames) as AppPath[]).map((path) => ({ locale, path, file: fileOf(locale, path) })));
