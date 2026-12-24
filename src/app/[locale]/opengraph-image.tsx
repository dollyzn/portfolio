import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import { LogoMark } from "@/components/ui/icons";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { site } from "@/lib/site";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = site.name;

export default async function OpengraphImage({ params }: LocaleParams) {
  const t = await getTranslations({ locale: await localeOf(params), namespace: "meta" });
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: 72, background: "#0e0e10", color: "#f2f2ef" }}>
      <LogoMark width={58} height={90} />
      <div style={{ display: "flex", flexDirection: "column", fontSize: 76, lineHeight: 1.14, letterSpacing: -3.4 }}>
        <span>{site.name}</span>
        <span style={{ color: "#96968f" }}>{t("role")}</span>
        <span style={{ marginTop: 26, fontSize: 34, letterSpacing: -0.8, color: "#7db0ff" }}>{t("ogBody")}</span>
      </div>
    </div>,
    size,
  );
}
