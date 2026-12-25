"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "@wrksz/themes/client";

/** O CSS decide qual rótulo aparece, então o HTML do servidor vale para os dois temas. */
export function ThemeButton() {
  const t = useTranslations("nav");
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button type="button" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} className="icon-button bg-surface">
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
