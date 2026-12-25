import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AimTrainer } from "@/components/aim/trainer";
import { Panel } from "@/components/site/panel";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "aim" });
  return pageMetadata(locale, "/mira", t("title"), t("metaDescription"));
}

export default function AimPage() {
  return (
    <Panel name="aim" full className="overflow-hidden">
      <AimTrainer />
    </Panel>
  );
}
