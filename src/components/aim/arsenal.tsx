"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Check, Lock } from "lucide-react";
import type { Engine } from "@/aim/engine";
import { GUN_IDS, rankOf, RARITY, SKIN_IDS, timed, type GunId, type Rarity, type SkinId } from "@/aim/progress";
import { updateProgress, useProgress } from "@/aim/store";
import { RankBadge } from "@/components/aim/rank";
import { shotName, usePortraits } from "@/components/aim/use-portraits";
import { useSeason } from "@/lib/use-season";
import { cn } from "@/lib/utils";

const TONE: Record<Rarity, string> = { comum: "#97a3b6", rara: "#5b9dff", epica: "#b98aff", secreta: "#ff7d6e", limitada: "#ffd24a" };

/** Toda skin que dá para ver hoje: as de festa só aparecem na época, ou para quem já ganhou. */
export function useSkins() {
  const season = useSeason();
  const { open } = useProgress();
  return SKIN_IDS.filter((id) => season || RARITY[id] !== "limitada" || open.includes(id));
}

type Props = { engine: Engine | null; trying: SkinId | null; onTry(skin: SkinId | null): void };

/** Armas de um lado, skins do outro, e a arma de verdade no meio, para girar. */
export function Arsenal({ engine, trying, onTry }: Props) {
  const t = useTranslations("aim");
  const format = useFormatter();
  const progress = useProgress();
  const skins = useSkins();
  const shown = trying ?? progress.skin;
  const photos = usePortraits(engine, [...GUN_IDS.map((id) => [id, progress.skin] as const), ...skins.map((id) => [progress.gun, id] as const)]);

  const record = (gun: GunId) => {
    const value = progress.records[gun];
    if (value === undefined) return t(`guns.${gun}.note`);
    const written = timed(gun) ? t("ms", { time: Math.round(value) }) : format.number(value, { style: "percent" });
    return `${t(`rank.${rankOf(gun, value).id}`)}, ${written.replace(" ", "\u00a0")}`;
  };

  return (
    <>
      <section aria-labelledby="armas" className="game-panel flex-none tall:order-2 tall:p-3 wide:w-64 wide:lg:w-[19rem] wide:xl:w-[21rem]">
        <h2 id="armas" className="game-title tall:sr-only">
          {t("weapons")}
        </h2>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 tall:-mx-3 tall:flex tall:overflow-x-auto tall:px-3 tall:[scrollbar-width:none]">
          {GUN_IDS.map((id) => {
            const open = progress.guns.includes(id);
            const best = progress.records[id];
            const photo = photos[shotName([id, progress.skin])];
            return (
              <li key={id} className="tall:w-36 tall:flex-none">
                <button
                  type="button"
                  aria-pressed={id === progress.gun}
                  aria-disabled={!open}
                  onClick={() => {
                    if (!open) return;
                    engine?.tick();
                    updateProgress((before) => ({ ...before, gun: id }));
                  }}
                  className="game-slot flex h-full w-full items-center gap-3 p-2.5 text-left tall:flex-col tall:items-start tall:justify-start tall:gap-1.5 tall:p-2"
                >
                  <span aria-hidden className="relative block aspect-[20/11] w-16 flex-none overflow-hidden rounded bg-[#14171d] tall:aspect-[20/9] tall:w-full xl:w-24">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a foto é tirada na hora, no navegador */}
                    {photo && <img src={photo} alt="" className={cn("size-full object-cover", !open && "opacity-30 grayscale")} />}
                    {!open && <Lock className="absolute inset-0 m-auto size-4.5" />}
                  </span>
                  <span className="min-w-0 leading-snug">
                    <span className="block font-medium tall:text-[0.9375rem]">
                      {t(`guns.${id}.name`)}
                      {!open && <span className="sr-only">{t("locked")}</span>}
                    </span>
                    <span className="block text-sm text-soft">{open ? record(id) : t(`guns.${id}.how`)}</span>
                  </span>
                  {best !== undefined && rankOf(id, best).level > 0 && <RankBadge level={rankOf(id, best).level} className="ml-auto size-7 flex-none text-[#ffd24a] tall:hidden" />}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="pointer-events-none flex min-w-0 flex-1 flex-col items-center text-center tall:order-1 tall:min-h-30 wide:justify-end wide:pb-2 wide:max-[64rem]:invisible">
        <p className="text-sm" style={{ color: TONE[RARITY[shown]] }}>
          {t(`rarity.${RARITY[shown]}`)}
        </p>
        <p className="text-2xl font-medium tracking-tight sm:text-3xl">{t(`skin.${shown}.name`)}</p>
        {/* O leitor de tela ouve o porquê do cadeado assim que a pessoa prova a skin. */}
        <p role="status" className="mt-1 text-[0.9375rem] text-soft">
          {trying ? `${t("trying")} ${t(`skin.${trying}.how`)}.` : <span aria-hidden>{t("spin")}</span>}
        </p>
      </div>

      <section aria-labelledby="skins" className="game-panel tall:order-3 tall:max-h-[44%] tall:p-3 wide:w-72 wide:flex-none wide:lg:w-[23rem] wide:xl:w-[27rem]">
        <h2 id="skins" className="game-title flex justify-between">
          {t("skins")}
          <span className="tabular-nums text-soft">{t("count", { owned: progress.open.length, total: skins.length })}</span>
        </h2>
        <ul className="grid grid-cols-2 gap-2 min-[22rem]:grid-cols-3 tall:sm:grid-cols-4">
          {skins.map((id) => {
            const open = progress.open.includes(id);
            const photo = photos[shotName([progress.gun, id])];
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-label={[t(`skin.${id}.name`), t(`rarity.${RARITY[id]}`), !open && t("locked")].filter(Boolean).join(", ")}
                  aria-pressed={id === progress.skin}
                  data-trying={id === trying || undefined}
                  onClick={() => {
                    engine?.tick();
                    // A bloqueada dá para provar: a arma do meio troca, e o jogo segue com a de antes.
                    onTry(open ? null : id);
                    if (open) updateProgress((before) => ({ ...before, skin: id }));
                  }}
                  style={{ "--tone": TONE[RARITY[id]] } as React.CSSProperties}
                  className="game-slot game-skin flex h-full w-full flex-col items-stretch justify-start overflow-hidden text-left"
                >
                  <span aria-hidden className="relative block aspect-[20/11] bg-[#14171d]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
                    {photo && <img src={photo} alt="" className={cn("size-full object-cover", !open && "opacity-55")} />}
                    {!open && <Lock className="absolute right-1.5 top-1.5 size-3.5 text-soft" />}
                    {id === progress.skin && <Check className="absolute right-1.5 top-1.5 size-4 text-accent" />}
                  </span>
                  <span className="block px-2 py-1.5 text-sm leading-snug">
                    {t(`skin.${id}.name`)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
