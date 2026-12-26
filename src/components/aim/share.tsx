"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Share2 } from "lucide-react";
import { drawCard } from "@/aim/card";
import { dareQuery } from "@/aim/challenge";
import { rankOf, scoreOf, skinOf, timed, type RoundResult } from "@/aim/progress";
import { readFrame, useProgress } from "@/aim/store";

/** Uma imagem do resultado e um link. No desafio do dia, o link já chama a outra pessoa para bater o tempo. */
export function Share({ result }: { result: RoundResult }) {
  const t = useTranslations("aim");
  const format = useFormatter();
  const progress = useProgress();
  const [said, setSaid] = useState<"saved" | "failed" | null>(null);
  const { gun, day } = result;
  const skin = skinOf(progress, gun);
  const score = scoreOf(result);
  if (score === null) return null;
  const written = timed(gun) ? t("ms", { time: Math.round(score) }) : format.number(score, { style: "percent" });

  const share = async () => {
    setSaid(null);
    const link = location.origin + location.pathname + (day ? dareQuery({ day, time: score }) : "");
    const text = t(day ? "share.dare" : "share.text", { score: written });
    try {
      const image = await drawCard({
        frame: readFrame() ?? "",
        title: t(day ? "daily" : "title"),
        score: written,
        label: t(timed(gun) ? "avg" : gun === "smg" ? "onTarget" : "bullets"),
        details: `${t(`rank.${rankOf(gun, score).id}`)}. ${t(`guns.${gun}.name`)}, ${t(`skin.${skin}.name`)}`,
        address: location.host + location.pathname,
      });
      const file = new File([image], "treino-de-mira.png", { type: "image/png" });
      if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text: `${text} ${link}` });
      // No computador, a imagem vai para os downloads e o link para a área de transferência.
      const url = URL.createObjectURL(image);
      Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      await navigator.clipboard.writeText(`${text} ${link}`);
      setSaid("saved");
    } catch (error) {
      // Fechou o menu de compartilhar: não é erro.
      if (!(error instanceof DOMException && error.name === "AbortError")) setSaid("failed");
    }
  };

  return (
    <>
      <button type="button" onClick={share} className="button button-quiet pointer-events-auto min-h-14 gap-2.5 px-6">
        <Share2 aria-hidden className="size-4.5" />
        {t(day ? "share.dareButton" : "share.button")}
      </button>
      <p role="status" className="basis-full text-[0.9375rem] text-soft empty:hidden">
        {said && t(`share.${said}`)}
      </p>
    </>
  );
}
