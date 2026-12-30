import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { IslandDemo } from "@/components/island/island-demo";
import { Panel } from "@/components/site/panel";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { getContributions } from "@/lib/github/get-contributions";
import { pageMetadata } from "@/lib/metadata";
import { site } from "@/lib/site";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "github" });
  return pageMetadata(locale, "/github", t("title"), t("metaDescription"));
}

export default async function GithubPage({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "github" });
  const { start, counts } = await getContributions();

  return (
    <Panel name="github">
      <IslandDemo start={start} counts={counts}>
        <h1 className="text-[clamp(1.75rem,3.2*var(--vw),2.625rem)]">{t("title")}</h1>
        <p className="mt-2.5 text-pretty max-sm:text-[0.9375rem] [@media(height<34rem)]:hidden">
          {t("lead")}{" "}
          <a href={site.github} className="pointer-events-auto whitespace-nowrap underline underline-offset-4">
            {t("profile")}
            <ArrowUpRight aria-hidden className="ml-0.5 inline size-4 align-[-0.15em]" />
          </a>
        </p>
      </IslandDemo>
    </Panel>
  );
}
