import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Panel } from "@/components/site/panel";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { GROUPS, type Credit } from "@/lab/credits";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "credits" });
  return pageMetadata(locale, "/lab/creditos", t("title"), t("metaDescription"));
}

export default async function CreditsPage({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "credits" });
  const lab = await getTranslations({ locale, namespace: "lab" });
  return (
    <Panel up={{ href: "/lab", label: lab("title") }} className="px-6 pb-14 pt-20 sm:px-12 sm:pt-24">
      <h1 className="text-[2.5rem]">{t("title")}</h1>
      <p className="mt-3 max-w-[40rem] text-lg text-soft">{t("lead")}</p>
      {(Object.entries(GROUPS) as [keyof typeof GROUPS, readonly Credit[]][]).map(([group, credits]) => (
        <section key={group} className="mt-12 max-w-[68rem]">
          <h2 className="text-2xl">{t(`groups.${group}`)}</h2>
          <ul className="mt-3 border-t border-line">
            {credits.map(({ name, by, licence, url, use }) => (
              <li key={name} className="grid gap-x-8 gap-y-0.5 border-b border-line py-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_9rem] sm:items-baseline">
                <div>
                  <a href={url} className="link">
                    {name}
                  </a>
                  {use && <p className="text-[0.9375rem] text-soft">{t(`uses.${use}` as "uses.piano")}</p>}
                </div>
                <p>{by === "–" ? t("traditional") : by}</p>
                <p className="text-soft">{licence === "public" ? t("public") : licence}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-12 max-w-[40rem] text-soft">{t("ours")}</p>
    </Panel>
  );
}
