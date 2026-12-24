import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ContactForm } from "@/components/contact-form";
import { Panel } from "@/components/site/panel";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { pageMetadata } from "@/lib/metadata";
import { site } from "@/lib/site";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "contact" });
  return pageMetadata(locale, "/contato", t("title"), t("metaDescription"));
}

export default async function ContactPage({ params }: LocaleParams) {
  const t = await getTranslations({ locale: await localeOf(params), namespace: "contact" });
  return (
    <Panel name="contact" className="grid grid-cols-1 content-start gap-x-16 gap-y-10 px-6 pb-10 pt-16 sm:p-12 lg:grid-cols-[2fr_3fr] lg:pr-28">
      <div>
        <h1 className="text-[2.5rem]">{t("title")}</h1>
        <p className="mt-4 max-w-[34ch] text-lg text-soft">{t("body")}</p>
        <p className="mt-8 text-soft">
          {t("direct")}{" "}
          <a href={`mailto:${site.email}`} className="link block w-fit py-1 text-ink">
            {site.email}
          </a>
        </p>
        <p className="mt-4 flex gap-6">
          <a href={site.github} className="link py-2">
            GitHub
          </a>
          <a href={site.linkedin} className="link py-2">
            LinkedIn
          </a>
        </p>
      </div>
      <div className="max-w-[40rem]">
        <ContactForm />
      </div>
    </Panel>
  );
}
