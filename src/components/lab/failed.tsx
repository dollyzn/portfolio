import { useTranslations } from "next-intl";

/** O navegador não deu 3D. Quase sempre é passageiro, e recarregar resolve. */
export function Failed() {
  const t = useTranslations("lab");
  return (
    <div className="absolute inset-0 grid place-items-center px-6">
      <div role="alert" className="grid justify-items-center gap-4 rounded-3xl bg-raised p-6 text-center text-ink">
        <p className="max-w-[24rem]">{t("failed")}</p>
        <button type="button" onClick={() => location.reload()} className="button button-quiet">
          {t("reload")}
        </button>
      </div>
    </div>
  );
}
