import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Panel } from "@/components/site/panel";
import { getContent } from "@/content";
import { Link } from "@/i18n/navigation";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { pageMetadata } from "@/lib/metadata";
import { site } from "@/lib/site";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "colophon" });
  return pageMetadata(locale, "/colofao", t("title"), t("metaDescription"));
}

export default async function ColophonPage({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "colophon" });
  return (
    <Panel className="px-6 pb-12 pt-16 sm:p-12">
      <h1 className="text-[2.5rem] sm:pr-16">{t("title")}</h1>
      <p className="mt-3 text-lg text-soft">{t("lead")}</p>
      <div className="mt-12 grid max-w-[68rem] gap-x-14 gap-y-9 md:grid-cols-2">
        {getContent(locale).colophon.map((note) => (
          <section key={note.title}>
            <h2 className="text-xl">{note.title}</h2>
            <p className="mt-2 text-soft">{note.body}</p>
          </section>
        ))}
      </div>
      <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3">
        <a href={site.repo} className="button button-primary">
          {t("source")}
        </a>
        <Link href="/mira/como-foi-feito" className="link py-2">
          {t("making")}
        </Link>
        <Link href="/lab/creditos" className="link py-2">
          {t("credits")}
        </Link>
      </div>
    </Panel>
  );
}
