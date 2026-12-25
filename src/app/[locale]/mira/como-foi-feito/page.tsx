import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { GUN_IDS, SKIN_IDS } from "@/aim/progress";
import { Bench } from "@/components/making/bench";
import { Sounds } from "@/components/making/sounds";
import { Panel } from "@/components/site/panel";
import { Link } from "@/i18n/navigation";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { pageMetadata } from "@/lib/metadata";
import { site } from "@/lib/site";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "making" });
  return pageMetadata(locale, "/mira/como-foi-feito", t("title"), t("metaDescription"));
}

const LIGHT = ["size", "pace", "kept", "photos"] as const;
const SPLIT = "grid gap-x-16 gap-y-7 border-t py-[clamp(2.75rem,6cqw,5rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]";

/** Como o treino de mira foi feito. O tamanho da tela aberta (`cqh`) dá a medida do palco. */
export default async function MakingPage({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "making" });
  const { aim, making } = await getMessages({ locale });
  const skins = SKIN_IDS.length;
  return (
    <Panel name="aim" className="px-5 pb-12 pt-5 [container-type:size] sm:px-10 wide:p-4">
      {/* Estes textos só servem aqui: as outras páginas não precisam carregar. */}
      <NextIntlClientProvider messages={{ aim, making }}>
        <Bench>
          <Link href="/mira" className="link inline-block w-fit py-2 text-[0.9375rem] text-soft">
            {t("back")}
          </Link>
          <h1 className="mt-4 text-[clamp(2.125rem,4.4cqw,3.5rem)]">{t("title")}</h1>
          <p className="mt-4 max-w-[34rem] text-lg text-soft">{t("lead")}</p>
        </Bench>

        <div className="mt-8 wide:px-8">
          <section aria-labelledby="peso" className={SPLIT}>
            <div>
              <h2 id="peso" className="text-3xl">
                {t("weight.title", { skins })}
              </h2>
              <p className="mt-3 max-w-[34rem] text-soft">{t("weight.body", { skins, total: skins * GUN_IDS.length })}</p>
            </div>
            <dl className="grid gap-7">
              <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
                <dt>{t("weight.images")}</dt>
                <dd className="text-5xl font-medium tracking-[-0.04em]">18 MB</dd>
                <dd aria-hidden className="h-7 w-full rounded-md bg-quiet/60" />
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
                <dt>{t("weight.code")}</dt>
                <dd className="text-5xl font-medium tracking-[-0.04em] text-accent">12 KB</dd>
                <dd aria-hidden className="w-full">
                  <span className="block h-7 w-0.75 rounded-xs bg-accent" />
                </dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="leve" className="border-t py-[clamp(2.75rem,6cqw,5rem)]">
            <h2 id="leve" className="text-3xl">
              {t("light.title")}
            </h2>
            <div className="mt-8 grid gap-x-16 gap-y-7 md:grid-cols-2">
              {LIGHT.map((name) => (
                <section key={name}>
                  <h3 className="text-xl">{t(`light.${name}.name`)}</h3>
                  <p className="mt-1.5 max-w-[36rem] text-soft">{t(`light.${name}.note`)}</p>
                </section>
              ))}
            </div>
          </section>

          <section aria-labelledby="sons" className={SPLIT}>
            <div>
              <h2 id="sons" className="text-3xl">
                {t("sounds.title")}
              </h2>
              <p className="mt-3 max-w-[34rem] text-soft">{t("sounds.body")}</p>
            </div>
            <Sounds />
          </section>

          <section aria-labelledby="testes" className={SPLIT}>
            <div>
              <h2 id="testes" className="text-3xl">
                {t("tests.title")}
              </h2>
              <p className="mt-3 max-w-[34rem] text-soft">{t("tests.body")}</p>
            </div>
            <div className="flex flex-wrap content-center items-center gap-2.5">
              <Link href="/mira" className="button button-primary">
                {t("tests.play")}
              </Link>
              <a href={`${site.repo}/tree/main/src/aim`} className="button button-quiet">
                {t("tests.source")}
              </a>
            </div>
          </section>
        </div>
      </NextIntlClientProvider>
    </Panel>
  );
}
