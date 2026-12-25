"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useThemeFade } from "@/lib/use-theme-fade";

/** O CSS decide qual rótulo aparece, então o HTML do servidor vale para os dois temas. */
export function ThemeButton() {
  const t = useTranslations("nav");
  const setTheme = useThemeFade();
  return (
    <button type="button" onClick={() => setTheme("other")} className="icon-button bg-surface">
      <span className="theme-light">
        <Moon aria-hidden className="size-4.5" />
        <span className="sr-only">{t("toDark")}</span>
      </span>
      <span className="theme-dark">
        <Sun aria-hidden className="size-4.5" />
        <span className="sr-only">{t("toLight")}</span>
      </span>
    </button>
  );
}
