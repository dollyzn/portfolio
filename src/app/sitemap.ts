import type { MetadataRoute } from "next";
import { routing, type AppPath } from "@/i18n/routing";
import { languagesOf, urlOf } from "@/lib/metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  return (Object.keys(routing.pathnames) as AppPath[]).flatMap((path) =>
    routing.locales.map((locale) => ({ url: urlOf(locale, path), alternates: { languages: languagesOf(path) } })),
  );
}
