import { getTranslations } from "next-intl/server";
import { Shoot404 } from "@/components/site/shoot-404";
import { Panel } from "@/components/site/panel";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <Panel className="flex flex-col items-start justify-end-safe px-6 py-16 sm:p-12">
      <Shoot404 />
      <h1 className="mt-6 text-[clamp(2.125rem,4*var(--vw),3.5rem)] tracking-[-0.045em]">{t("title")}</h1>
      <p className="mt-3 text-lg text-soft">{t("body")}</p>
      <Link href="/" className="button button-primary mt-8">
        {t("home")}
      </Link>
    </Panel>
  );
}
