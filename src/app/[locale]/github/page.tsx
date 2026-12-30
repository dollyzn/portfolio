import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { IslandDemo } from "@/components/island/island-demo";
import { Panel } from "@/components/site/panel";
import { longestRun } from "@/island/plan";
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
  const streak = longestRun(counts).length;

  return (
    <Panel name="github">
      <IslandDemo start={start} counts={counts}>
        <p className="mt-2.5 text-pretty max-sm:text-[0.9375rem] [@media(height<34rem)]:hidden">
          {t("lead")} {streak >= 3 && t("streak", { count: streak })}{" "}
          <a href={site.github} className="pointer-events-auto whitespace-nowrap underline underline-offset-4">
            {t("profile")}
            <ArrowUpRight aria-hidden className="ml-0.5 inline size-4 align-[-0.15em]" />
          </a>
        </p>
      </IslandDemo>
    </Panel>
  );
}
