import { useTranslations } from "next-intl";

/** O navegador não deu 3D. Quase sempre é passageiro, e recarregar resolve. */
export function Failed() {
  const t = useTranslations("lab");
  return (
    <div role="alert" className="absolute inset-0 grid place-content-center justify-items-center gap-4 px-6 text-center">
      <p className="max-w-[24rem]">{t("failed")}</p>
      <button type="button" onClick={() => location.reload()} className="button button-quiet">
        {t("reload")}
      </button>
    </div>
  );
}
