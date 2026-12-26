import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Panel } from "@/components/site/panel";
import { ResumeLink } from "@/components/site/resume-link";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import type { AppPath } from "@/i18n/routing";
import { pageMetadata } from "@/lib/metadata";
import { site } from "@/lib/site";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "about" });
  return pageMetadata(locale, "/sobre", t("title"), t("metaDescription"));
}

const to = (href: AppPath) =>
  function Inline(text: React.ReactNode) {
    return (
      <Link href={href} className="link">
        {text}
      </Link>
    );
  };

export default async function AboutPage({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "about" });
  const facts = t.raw("facts") as { term: string; detail: string }[];

  return (
    <Panel name="photo" className="grid grid-cols-1 lg:grid-cols-[45fr_55fr]">
      <div className="relative lg:sticky lg:top-0 lg:h-[calc(100dvh-3.6rem)]">
          <Image
            src="/nata.webp"
            alt={t("photo")}
            width={1600}
            height={2000}
            preload
            sizes="(width >= 64rem) 45vw, 100vw"
            className="aspect-square w-full object-cover object-[50%_55%] sm:aspect-[6/5] lg:absolute lg:inset-0 lg:h-full"
          />
      </div>
      <div className="flex flex-col px-6 py-8 sm:p-12">
        <h1 className="max-w-[20ch] text-[2.125rem] lg:pr-10">
          <span className="block text-accent">{t("hi")}</span> {t("headline")}
        </h1>
        <div className="mt-6 grid max-w-[38rem] gap-3.5">
          <p>{t("body.start")}</p>
          <p>{t.rich("body.project", { case: to("/react-menu") })}</p>
          <p>{t.rich("body.games", { aim: to("/mira") })}</p>
        </div>
        <dl className="mt-9 grid gap-3">
          {facts.map((fact) => (
            <div key={fact.term} className="flex flex-wrap gap-x-6">
              <dt className="w-32 text-soft">{fact.term}</dt>
              <dd>{fact.detail}</dd>
            </div>
          ))}
          <div className="flex flex-wrap gap-x-6">
            <dt className="w-32 text-soft">{t("worked")}</dt>
            <dd>{t("workedAt")}</dd>
          </div>
        </dl>
        <ul className="mt-6 flex flex-wrap gap-x-6">
          <li>
            <Link href="/experiencia" className="link inline-block py-2">
              {t("seeExperience")}
            </Link>
          </li>
          <li>
            <Link href="/tecnologias" className="link inline-block py-2">
              {t("seeTech")}
            </Link>
          </li>
          <li>
            <ResumeLink locale={locale} className="link inline-flex items-center py-2" />
          </li>
        </ul>
        <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/contato" className="button button-primary">
            {t("contact")}
          </Link>
          <a href={site.github} className="link py-2">
            GitHub
          </a>
          <a href={site.linkedin} className="link py-2">
            LinkedIn
          </a>
        </div>

        <Link href="/colofao" className="link mt-auto w-fit pb-2 pt-10 text-[0.9375rem] text-soft">
          {t("colophon")}
        </Link>
      </div>
    </Panel>
  );
}
