import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RobotDemo } from "@/components/robot/robot-demo";
import { Panel } from "@/components/site/panel";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { Way } from "@/lib/robot/robot";
import { pageMetadata } from "@/lib/metadata";

/** As quatro regras em Python, com o mínimo para dar para ler em voz alta. */
const SNIPPETS: Record<AppLocale, Record<Way, string>> = {
  pt: {
    portal: `for tentativa in range(3):\n    if portal.abriu():\n        break\n    sleep(2 ** (tentativa + 1))\nelse:\n    avisa("Portal fora do ar")`,
    value: `if fatura.valor != pedido.valor:\n    separa(fatura, "valor")\n    continue\n\nlanca(fatura)`,
    popup: `if not erp.na_frente():\n    fecha_avisos()\n    erp.traz_para_frente()\n\nerp.preenche(campo, valor)`,
    kill: `if erp.existe(fatura.numero):\n    marca_lancada(fatura)\nelse:\n    lanca(fatura)`,
  },
  en: {
    portal: `for attempt in range(3):\n    if portal.is_up():\n        break\n    sleep(2 ** (attempt + 1))\nelse:\n    notify("Portal is down")`,
    value: `if bill.amount != order.amount:\n    set_aside(bill, "amount")\n    continue\n\nenter(bill)`,
    popup: `if not erp.is_in_front():\n    close_popups()\n    erp.bring_to_front()\n\nerp.fill(field, value)`,
    kill: `if erp.has(bill.number):\n    mark_as_entered(bill)\nelse:\n    enter(bill)`,
  },
};

const TOOLS = ["portals", "programs", "papers"] as const;

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "robots" });
  return pageMetadata(locale, "/robos", t("title"), t("metaDescription"));
}

export default async function RobotsPage({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "robots" });
  return (
    <Panel name="robots" className="px-4 pb-12 pt-16 sm:p-10">
      <h1 className="text-[clamp(2rem,3.2*var(--vw),2.625rem)] sm:pr-16">{t("title")}</h1>
      <p className="mb-7 mt-2 max-w-[46rem] text-soft">{t("lead")}</p>
      <RobotDemo snippets={SNIPPETS[locale]} />
      <div className="mt-14 flex flex-wrap items-end justify-between gap-x-10 gap-y-8 border-t pt-8">
        <dl className="grid gap-2.5">
          {TOOLS.map((tool) => (
            <div key={tool} className="grid gap-x-4 sm:grid-cols-[8rem_1fr]">
              <dt className="font-medium">{t(`tools.${tool}.0`)}</dt>
              <dd className="text-soft">{t(`tools.${tool}.1`)}</dd>
            </div>
          ))}
        </dl>
        <div className="sm:text-right">
          <p>{t("ask")}</p>
          <Link href="/contato" className="button button-primary mt-3.5">
            {t("contact")}
          </Link>
        </div>
      </div>
    </Panel>
  );
}
