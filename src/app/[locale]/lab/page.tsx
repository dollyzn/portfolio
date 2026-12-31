import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PREVIEWS } from "@/components/lab/previews";
import { SENSE_ICONS } from "@/components/lab/sense-icons";
import { Panel } from "@/components/site/panel";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { EXPERIMENTS, type SenseId } from "@/lab/experiments";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "lab" });
  return pageMetadata(locale, "/lab", t("title"), t("metaDescription"));
}

export default async function LabPage({ params }: LocaleParams) {
  const t = await getTranslations({ locale: await localeOf(params), namespace: "lab" });
  return (
    <Panel className="px-5 pb-14 pt-14 [container-type:inline-size] sm:px-10 sm:pt-16">
      <h1 className="text-[clamp(2.75rem,7cqw,5.5rem)]">{t("title")}</h1>
      <p className="mt-4 max-w-[36rem] text-lg text-soft">{t("lead")}</p>
      <ul className="lab-gallery mt-10">
        {EXPERIMENTS.map(({ id, path, ...one }) => {
          const sense = one.sense as SenseId;
          const Preview = PREVIEWS[id];
          const Icon = sense === "none" ? null : SENSE_ICONS[sense];
          return (
            <li key={id} className="lab-item group relative">
              <div aria-hidden className={`lab-poster lab-${id}`}>
                <Preview />
              </div>
              <h2 className="mt-4 text-2xl">
                <Link href={path} className="after:absolute after:inset-0 after:rounded-[1.75rem] group-hover:text-accent">
                  {t(`items.${id}.title`)}
                </Link>
              </h2>
              <p className="mt-1 max-w-[30rem] text-soft">{t(`items.${id}.line`)}</p>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-soft">
                {Icon && <Icon aria-hidden className="size-4" />}
                {sense === "none" ? t("noSense") : t(`senses.${sense}.name`)}
              </p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
