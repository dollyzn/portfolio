import type { Metadata } from "next";
import { getPathname } from "@/i18n/navigation";
import type { AppLocale, AppPath } from "@/i18n/routing";
import { SHARE_SIZE, shareHref } from "@/share/file";
import { site } from "./site";

export const urlOf = (locale: AppLocale, href: AppPath) => `${site.url}${getPathname({ locale, href })}`.replace(/\/$/, "");

export const languagesOf = (path: AppPath) => ({
  "pt-BR": urlOf("pt", path),
  en: urlOf("en", path),
  "x-default": urlOf("pt", path),
});

export function pageMetadata(locale: AppLocale, path: AppPath, title: string, description: string): Metadata {
  const url = urlOf(locale, path);
  const image = { url: `${site.url}${shareHref(locale, path)}`, ...SHARE_SIZE, alt: title };
  return {
    title: path === "/" ? { absolute: title } : title,
    description,
    alternates: { canonical: url, languages: languagesOf(path) },
    openGraph: { type: "website", siteName: site.name, locale: locale === "pt" ? "pt_BR" : "en_US", url, title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
