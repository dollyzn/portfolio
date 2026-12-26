import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { NetworkDemo } from "@/components/case/network-demo";
import { QueueDemo } from "@/components/case/queue-demo";
import { PipoDemo } from "@/components/pipo/pipo-demo";
import { PipoTour } from "@/components/pipo/pipo-tour";
import { Panel } from "@/components/site/panel";
import { getContent } from "@/content";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/metadata";
import { projects } from "@/lib/site";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "case" });
  return pageMetadata(locale, "/react-menu", t("title"), t("metaDescription"));
}

const DEMOS: Record<string, React.ComponentType> = { cozinha: QueueDemo, rede: NetworkDemo };

/** Primeiro a história, para quem vai usar. As decisões técnicas vêm depois, para quem quer ver por dentro. */
export default async function CasePage({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const { decisions, screens } = getContent(locale);
  const t = await getTranslations({ locale, namespace: "case" });
  const numbers = t.raw("numbers") as { value: string; label: string }[];
  const built = t.raw("built") as { term: string; detail: string }[];

  return (
    <Panel name="react-menu" className="px-5 pb-12 pt-16 sm:p-10">
      <h1 className="text-[clamp(2rem,3.2*var(--vw),2.625rem)] sm:pr-16">{t("headline")}</h1>
      <p className="mb-8 mt-2 max-w-[46rem] text-soft">{t("lead")}</p>
      <PipoTour screens={screens} />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-10 gap-y-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/contato" className="button button-primary">
            {t("project")}
          </Link>
          <a href={projects.reactMenu} className="link py-2">
            {t("code")}
          </a>
        </div>
        <p className="max-w-[34rem] text-[0.9375rem] text-soft">{t("proof")}</p>
      </div>

      <section aria-labelledby="lugar" className="mt-20">
        <div className="grid items-center gap-x-12 gap-y-6 lg:grid-cols-2">
          <Image src="/jj/carrinho.webp" alt={t("photo")} width={680} height={383} sizes="(width >= 64rem) 40rem, 100vw" className="h-auto w-full rounded-2xl" />
          <div>
            <h2 id="lugar" className="text-3xl">
              {t("placeTitle")}
            </h2>
            <p className="mt-3 max-w-[34rem] text-lg text-soft">{t("placeBody")}</p>
            <dl className="mt-7 grid grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-2">
              {numbers.map((item) => (
                <div key={item.label} className="col-span-2 grid grid-cols-subgrid items-baseline">
                  <dt className="order-2 text-balance text-soft">{item.label}</dt>
                  <dd className="text-right text-3xl font-medium tabular-nums">{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <figure className="mt-10 max-w-[58rem] border-t pt-8">
          <blockquote className="text-pretty text-xl leading-relaxed sm:text-2xl sm:leading-relaxed">“{t("quote")}”</blockquote>
          <figcaption className="mt-4 text-soft">{t("quoteBy")}</figcaption>
        </figure>
      </section>

      <section aria-labelledby="pipo" className="mt-20">
        <h2 id="pipo" className="text-3xl">
          {t("pipoTitle")}
        </h2>
        <p className="mt-3 max-w-[60ch] text-lg text-soft">{t("pipoBody")}</p>
        <div role="group" aria-label={`${t("tryIt")}: ${t("pipoTitle")}`} className="mt-8 rounded-3xl bg-surface p-4 sm:p-8">
          <PipoDemo />
        </div>
        <p className="mt-4 text-[0.9375rem] text-soft">
          <a href={projects.adr("0023-store-assistant")} className="link mr-6 inline-block py-2 text-ink">
            {t("adr", { number: "0023" })}
          </a>
          {t.rich("pipoCredit", {
            lib: (name) => (
              <a href="https://github.com/fayazara/robot-heads" className="link">
                {name}
              </a>
            ),
          })}
        </p>
      </section>

      <section aria-labelledby="decisoes" className="mt-20">
        <h2 id="decisoes" className="text-3xl">
          {t("decisionsTitle")}
        </h2>
        <p className="mt-3 max-w-[60ch] text-lg text-soft">{t("decisionsBody")}</p>
        <div className="mt-10 grid gap-14">
          {decisions.map((decision) => {
            const Demo = DEMOS[decision.id];
            return (
              <section key={decision.id} id={decision.id} aria-labelledby={`${decision.id}-titulo`} className="border-t pt-8">
                <h3 id={`${decision.id}-titulo`} className="text-2xl">
                  {decision.title}
                </h3>
                <dl className="mt-5 grid gap-x-12 gap-y-5 md:grid-cols-2">
                  {(["problem", "decision", "discarded", "cost"] as const).map((part) => (
                    <div key={part} className="max-w-[60ch]">
                      <dt className="font-medium">{t(part)}</dt>
                      <dd className="mt-1 text-soft">{decision[part]}</dd>
                    </div>
                  ))}
                </dl>
                <a href={projects.adr(decision.adr)} className="link mt-4 inline-block py-2">
                  {t("adr", { number: decision.adrNumber })}
                </a>
                {Demo && (
                  <div role="group" aria-label={`${t("tryIt")}: ${decision.title}`} className="mt-6 rounded-3xl bg-surface p-5 sm:p-8">
                    <Demo />
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <a href={projects.decisions} className="button button-quiet mt-10">
          {t("allDecisions")}
        </a>
      </section>

      <section aria-labelledby="feito" className="mt-20">
        <h2 id="feito" className="text-3xl">
          {t("builtTitle")}
        </h2>
        <dl className="mt-6">
          {built.map((item) => (
            <div key={item.term} className="grid gap-x-10 border-t py-4 md:grid-cols-[14rem_1fr]">
              <dt className="font-medium">{item.term}</dt>
              <dd className="text-soft">{item.detail}</dd>
            </div>
          ))}
        </dl>
      </section>
    </Panel>
  );
}
