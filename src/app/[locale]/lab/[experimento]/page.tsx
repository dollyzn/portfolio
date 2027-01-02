import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Experiment } from "@/components/lab/experiment";
import { StageTools } from "@/components/lab/stage";
import { Trace } from "@/components/lab/trace";
import { Panel } from "@/components/site/panel";
import { localeOf } from "@/i18n/locale";
import { EXPERIMENTS, experimentAt, nextOf, slugOf } from "@/lab/experiments";
import { stopOf, TOUR } from "@/lab/tour";
import { pageMetadata } from "@/lib/metadata";

type Params = { params: Promise<{ locale: string; experimento: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => EXPERIMENTS.map(({ path }) => ({ experimento: slugOf(path) }));

async function read(params: Params["params"]) {
  const experiment = experimentAt((await params).experimento);
  if (!experiment) notFound();
  return { locale: await localeOf(params), experiment };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, experiment } = await read(params);
  const t = await getTranslations({ locale, namespace: `lab.items.${experiment.id}` });
  return pageMetadata(locale, experiment.path, t("title"), t("metaDescription"));
}

export default async function ExperimentPage({ params }: Params) {
  const { locale, experiment } = await read(params);
  const { id } = experiment;
  const t = await getTranslations({ locale, namespace: "lab" });
  const { lab } = await getMessages({ locale });
  const next = nextOf(id);
  const at = stopOf(id);
  const after = EXPERIMENTS.find((one) => one.id === TOUR[at + 1]);
  return (
    <Panel full="themed" up={{ href: "/lab", label: t("title") }} skin={`lab-${id}`} className="relative overflow-hidden">
      {/* Só os textos deste experimento: os outros não precisam vir junto. */}
      <NextIntlClientProvider messages={{ lab: { ...lab, items: { [id]: lab.items[id] } } } as never}>
        <Trace id={id} />
        <Experiment id={id} />
        <StageTools id={id} visit={at < 0 ? undefined : { at, stop: TOUR[at], next: after ? { href: after.path, title: t(`items.${after.id}.title`) } : null }} plate={"xray" in experiment} next={{ href: next.path, title: t(`items.${next.id}.title`) }} sound={"sound" in experiment} />
        <div className="lab-dock">
          <div>
            <h1 className="text-2xl">{t(`items.${id}.title`)}</h1>
            <p className="mt-1 max-w-[25rem] text-[0.9375rem] leading-snug pointer-coarse:hidden">{t(`items.${id}.hint`)}</p>
            <p className="mt-1 max-w-[25rem] text-[0.9375rem] leading-snug pointer-fine:hidden">{t(`items.${id}.hintTouch`)}</p>
          </div>
          <div id="lab-controls" className="lab-controls" />
        </div>
      </NextIntlClientProvider>
    </Panel>
  );
}
