"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useThemeFade } from "@/lib/use-theme-fade";

/** Trocas seguidas neste tempo, em ms, irritam alguém. */
const PATIENCE = 4000;
const LIMIT = 5;
let clicks: number[] = [];

function annoy() {
  // O relógio do sistema pode ser corrigido no meio dos cliques. Este só anda para a frente.
  const now = performance.now();
  clicks = [...clicks.filter((time) => now - time < PATIENCE), now];
  if (clicks.length < LIMIT) return;
  clicks = [];
  // Só quem insiste baixa isto. Flash ou smoke, no sorteio.
  void import("@/lib/grenade").then(({ throwGrenade }) => throwGrenade()).catch(() => {});
}

/** O CSS decide qual rótulo aparece, então o HTML do servidor vale para os dois temas. */
export function ThemeButton() {
  const t = useTranslations("nav");
  const setTheme = useThemeFade();
  return (
    <button
      type="button"
      onClick={() => {
        setTheme("other");
        annoy();
      }}
      className="icon-button bg-surface"
    >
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
