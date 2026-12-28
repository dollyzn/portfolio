import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ContactForm } from "@/components/contact-form";
import { Panel } from "@/components/site/panel";
import { CopyButton } from "@/components/ui/copy-button";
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
    <Panel name="contact" className="flex flex-col px-6 pb-10 pt-16 sm:p-12">
      <ContactForm>
        <h1 className="text-[2.5rem]">{t("title")}</h1>
        <p className="mt-4 max-w-[34ch] text-lg text-soft">{t.rich("body", { nb: (text) => <span className="whitespace-nowrap">{text}</span> })}</p>
        <p className="mt-6 text-soft">
          {t("direct")}{" "}
          <span className="inline-flex items-center gap-1">
            <a href={`mailto:${site.email}`} className="link py-1 text-ink">
              {site.email}
            </a>
            <CopyButton text={site.email} label={t("copyEmail")} done={t("emailCopied")} />
          </span>
        </p>
        <p className="mt-2 flex gap-6">
          <a href={site.github} className="link py-2">
            GitHub
          </a>
          <a href={site.linkedin} className="link py-2">
            LinkedIn
          </a>
        </p>
      </ContactForm>
    </Panel>
  );
}
