import { Fragment, type ReactNode } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Gallery } from "@/components/lab/gallery";
import { PREVIEWS } from "@/components/lab/previews";
import { SENSE_ICONS } from "@/components/lab/sense-icons";
import { HoverLink } from "@/components/site/hover-link";
import { Panel } from "@/components/site/panel";
import { Link } from "@/i18n/navigation";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { EXPERIMENTS, sensesOf, type ExperimentId, type SenseId } from "@/lab/experiments";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "lab" });
  return pageMetadata(locale, "/lab", t("title"), t("metaDescription"));
}

export default async function LabPage({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "lab" });
  const { lab } = await getMessages({ locale });
  const cards = Object.fromEntries(
    EXPERIMENTS.map((one) => {
      const { id, path } = one;
      const Preview = PREVIEWS[id];
      return [
        id,
        <Fragment key={id}>
          <div aria-hidden className={`lab-poster lab-${id}`}>
            <Preview />
          </div>
          <h2 className="mt-4 text-2xl">
            <HoverLink href={path} className="after:absolute after:inset-0 after:rounded-[1.75rem] group-hover:text-accent">
              {t(`items.${id}.title`)}
            </HoverLink>
          </h2>
          <p className="mt-1 max-w-[30rem] text-soft">{t(`items.${id}.line`)}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-soft">
            {(sensesOf(one) as SenseId[]).map((sense) => {
              const Icon = sense === "none" ? null : SENSE_ICONS[sense];
              return (
                <span key={sense} className="flex items-center gap-1.5">
                  {Icon && <Icon aria-hidden className="size-4" />}
                  {sense === "none" ? t("noSense") : t(`senses.${sense}.name`)}
                </span>
              );
            })}
          </p>
        </Fragment>,
      ];
    }),
  ) as Record<ExperimentId, ReactNode>;
  const titles = Object.fromEntries(EXPERIMENTS.map(({ id }) => [id, t(`items.${id}.title`)])) as Record<ExperimentId, string>;
  return (
    <Panel name="lab" className="px-5 pb-14 pt-14 [container-type:inline-size] sm:px-10 sm:pt-16">
      <h1 className="text-[clamp(2.75rem,7cqw,5.5rem)]">{t("title")}</h1>
      <p className="mt-4 max-w-[36rem] text-lg text-soft">{t("lead")}</p>
      <NextIntlClientProvider messages={{ lab: { ...lab, items: {} } } as never}>
        <Gallery cards={cards} titles={titles} />
      </NextIntlClientProvider>
      <p className="mt-14 text-soft">
        <Link href="/lab/creditos" className="link py-2">
          {t("behind.credits")}
        </Link>
      </p>
    </Panel>
  );
}
