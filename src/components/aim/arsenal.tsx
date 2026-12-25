"use client";

import { useTranslations } from "next-intl";
import { Check, Lock } from "lucide-react";
import type { Engine } from "@/aim/engine";
import { GUN_IDS, knifeSteps, rankOf, RARITY, type SkinId } from "@/aim/progress";
import { updateProgress, useProgress } from "@/aim/store";
import { RankBadge } from "@/components/aim/rank";
import { Portrait } from "@/components/aim/portrait";
import { TONE, useRecord, useSkins } from "@/components/aim/collection";
import { cn } from "@/lib/utils";

type Props = { engine: Engine | null; trying: SkinId | null; onTry(skin: SkinId | null): void; /** A faca está no lugar da arma. */ knife: boolean; onKnife(show: boolean): void };

/** Armas de um lado, skins do outro, e a arma de verdade no meio, para girar. */
export function Arsenal({ engine, trying, onTry, knife, onKnife }: Props) {
  const t = useTranslations("aim");
  const progress = useProgress();
  const skins = useSkins();
  const record = useRecord();
  const shown = trying ?? progress.skin;

  return (
    <>
      <section aria-labelledby="armas" className="game-panel flex-none tall:order-2 tall:p-3 wide:w-64 wide:lg:w-[19rem] wide:xl:w-[21rem]">
        <h2 id="armas" className="game-title tall:sr-only">
          {t("weapons")}
        </h2>
        {/* `relative`: o texto só para leitor de tela rola junto com a lista. Sem isso, ele alarga a tela inteira. */}
        <ul className="relative grid grid-cols-[minmax(0,1fr)] gap-2 tall:-mx-3 tall:flex tall:overflow-x-auto tall:px-3 tall:[scrollbar-width:none]">
          {GUN_IDS.map((id) => {
            const open = progress.guns.includes(id);
            const best = progress.records[id];
            return (
              <li key={id} className="tall:w-36 tall:flex-none">
                <button
                  type="button"
                  aria-pressed={id === progress.gun && !knife}
                  aria-disabled={!open}
                  onClick={() => {
                    if (!open) return;
                    engine?.tick();
                    onKnife(false);
                    updateProgress((before) => ({ ...before, gun: id }));
                  }}
                  className="game-slot flex h-full w-full items-center gap-3 p-2.5 text-left tall:flex-col tall:items-start tall:justify-start tall:gap-1.5 tall:p-2"
                >
                  <span aria-hidden className="relative block aspect-[20/11] w-16 flex-none overflow-hidden rounded bg-[#14171d] tall:aspect-[20/9] tall:w-full xl:w-24">
                    <Portrait engine={engine} gun={id} skin={progress.skin} className={cn("size-full object-cover", !open && "opacity-30 grayscale")} />
                    {!open && <Lock className="absolute inset-0 m-auto size-4.5" />}
                  </span>
                  <span className="min-w-0 leading-snug">
                    <span className="block font-medium tall:text-[0.9375rem]">
                      {t(`guns.${id}.name`)}
                      {!open && <span className="sr-only">{t("locked")}</span>}
                    </span>
                    <span className="block text-sm text-soft">{open ? (record(id) ?? t(`guns.${id}.note`)) : t(`guns.${id}.how`)}</span>
                  </span>
                  {best !== undefined && rankOf(id, best).level > 0 && <RankBadge level={rankOf(id, best).level} className="ml-auto size-7 flex-none text-[#ffd24a] tall:hidden" />}
                </button>
              </li>
            );
          })}
          <li className="tall:w-36 tall:flex-none">
            {/* Bloqueada também dá para ver: é para dar vontade. */}
            <button
              type="button"
              aria-pressed={knife}
              onClick={() => {
                engine?.tick();
                onKnife(true);
              }}
              className="game-slot flex h-full w-full items-center gap-3 p-2.5 text-left tall:flex-col tall:items-start tall:justify-start tall:gap-1.5 tall:p-2"
            >
              <span aria-hidden className="relative block aspect-[20/11] w-16 flex-none overflow-hidden rounded bg-[#14171d] tall:aspect-[20/9] tall:w-full xl:w-24">
                <Portrait engine={engine} gun="knife" skin={progress.skin} className={cn("size-full object-cover", !progress.knife && "opacity-30 grayscale")} />
                {!progress.knife && <Lock className="absolute inset-0 m-auto size-4.5" />}
              </span>
              <span className="min-w-0 leading-snug">
                <span className="block font-medium tall:text-[0.9375rem]">
                  {t("knife.name")}
                  {!progress.knife && <span className="sr-only">{t("locked")}</span>}
                </span>
                <span className="block text-sm text-soft">{progress.knife ? (
                    <>
                      <span className="pointer-coarse:hidden">{t("knife.note")}</span>
                      <span className="pointer-fine:hidden">{t("knife.noteTouch")}</span>
                    </>
                  ) : (
                    t("knife.how", { count: knifeSteps(progress.records) })
                  )}</span>
              </span>
            </button>
          </li>
        </ul>
      </section>

      <div className="pointer-events-none flex min-w-0 flex-1 flex-col items-center text-center tall:order-1 tall:min-h-30 wide:justify-end wide:pb-2 wide:max-[64rem]:invisible">
        <p className="text-sm" style={{ color: TONE[RARITY[shown]] }}>
          {t(`rarity.${RARITY[shown]}`)}
        </p>
        <p className="text-2xl font-medium tracking-tight sm:text-3xl">{t(`skin.${shown}.name`)}</p>
        {/* O leitor de tela ouve o porquê do cadeado assim que a pessoa prova a skin. */}
        {/* No celular a arma fica logo abaixo, e tocar na skin já mostra o efeito. */}
        <p className="text-[0.9375rem] tall:sr-only">{t("onHit", { effect: t(`skin.${shown}.hit`) })}</p>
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
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-label={[t(`skin.${id}.name`), t(`rarity.${RARITY[id]}`), !open && t("locked")].filter(Boolean).join(", ")}
                  aria-pressed={id === progress.skin}
                  data-trying={id === trying || undefined}
                  onClick={() => {
                    engine?.tick();
                    engine?.sample(id);
                    // A bloqueada dá para provar: a arma do meio troca, e o jogo segue com a de antes.
                    onTry(open ? null : id);
                    if (open) updateProgress((before) => ({ ...before, skin: id }));
                  }}
                  style={{ "--tone": TONE[RARITY[id]] } as React.CSSProperties}
                  className="game-slot game-skin flex h-full w-full flex-col items-stretch justify-start overflow-hidden text-left"
                >
                  <span aria-hidden className="relative block aspect-[20/11] bg-[#14171d]">
                    <Portrait engine={engine} gun={knife ? "knife" : progress.gun} skin={id} className={cn("size-full object-cover", !open && "opacity-55")} />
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
