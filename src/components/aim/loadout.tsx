"use client";

import { useId, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import { GUN_IDS, SKIN_IDS, timed, WORLD_IDS, type GunId, type SkinId, type WorldId } from "@/aim/progress";
import { updateProgress, useProgress } from "@/aim/store";
import { cn } from "@/lib/utils";

const SKIN: Record<SkinId, string> = {
  grafite: "linear-gradient(135deg, #6d7480, #2b2f36)",
  eletrico: "repeating-linear-gradient(45deg, #1f5fd0 0 6px, #6fb0ff 6px 10px)",
  precisao: "repeating-radial-gradient(circle, #eef1f5 0 4px, #2f6fd6 4px 6px)",
  mar: "linear-gradient(135deg, #031a3a, #0a7f93 60%, #5ff2dc)",
  pastel: "linear-gradient(180deg, #ffdc5e 0 30%, #d98d2e 30%)",
  neon: "linear-gradient(180deg, #2a1259, #e0358f 55%, #ff9d5c)",
  camuflagem: "conic-gradient(#4a5236 0 20%, #8d8560 0 45%, #2b3022 0 65%, #6f7350 0)",
  dragao: "repeating-radial-gradient(circle at 50% 0, #ffd66e 0 5px, #78280c 5px 9px)",
  terminal: "repeating-linear-gradient(0deg, #0b110c 0 4px, #7dff9a 4px 6px)",
  diamante: "conic-gradient(#4fe0d6 25%, #22a7a8 0 50%, #b9fff8 0 75%, #33c9c4 0) 0 0 / 50% 50%",
  abissal: "radial-gradient(circle at 30% 35%, #46f0ff, transparent 32%), radial-gradient(circle at 72% 68%, #ff5fd2, transparent 28%), #050b1c",
};
const WORLD: Record<WorldId, string> = {
  sala: "linear-gradient(180deg, #2b2e35 0 62%, #3f8cff 62% 68%, #17191e 68%)",
  mar: "linear-gradient(180deg, #2f9fc0, #0a4a66 55%, #c9b98c 55%)",
  blocos: "linear-gradient(180deg, #8fc8f5 0 45%, #6bab47 45% 65%, #7a5636 65%)",
};

type Item = { id: string; name: string; note: string; open: boolean; inUse: boolean; swatch?: string; use(): void };

function Choices({ title, items, columns }: { title: string; items: Item[]; columns: string }) {
  const t = useTranslations("aim");
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-2.5 text-base tracking-normal text-soft">
        {title}
      </h2>
      <ul className={cn("grid gap-2", columns)}>
        {items.map(({ id, name, note, open, inUse, swatch, use }) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={inUse}
              aria-disabled={!open}
              onClick={() => open && use()}
              className={cn(
                "flex h-full min-h-15.5 w-full items-center gap-3 rounded-2xl border-2 bg-surface px-3 py-2 text-left",
                (swatch || !open) && "max-sm:flex-col max-sm:items-start max-sm:gap-2 max-sm:py-3",
                inUse ? "border-accent" : "border-transparent",
                open ? "hover:border-accent/60" : "cursor-not-allowed!",
              )}
            >
              {(swatch || !open) && (
                <span aria-hidden className="grid size-8.5 flex-none place-items-center overflow-hidden rounded-[0.625rem] text-white" style={{ background: swatch ?? "#2b2f36" }}>
                  {!open && (
                    <span className="grid size-full place-items-center bg-black/55">
                      <Lock className="size-3.5" />
                    </span>
                  )}
                </span>
              )}
              <span className="min-w-0 max-w-full wrap-anywhere leading-snug">
                <span className="block text-base font-medium">
                  {name}
                  {!open && <span className="sr-only">, {t("locked")}</span>}
                </span>
                <span className="block text-sm text-soft">{note}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Armas, cenários e skins: o que está aberto, o que está em uso e como abrir o resto. */
export function Loadout(): ReactNode {
  const t = useTranslations("aim");
  const format = useFormatter();
  const progress = useProgress();

  const record = (gun: GunId) => {
    const value = progress.records[gun];
    if (value === undefined) return t(`guns.${gun}.note`);
    return timed(gun) ? t("recordMs", { time: Math.round(value) }) : t("recordPercent", { value: format.number(value, { style: "percent" }) });
  };

  return (
    <div className="grid gap-x-7 gap-y-5 lg:grid-cols-[2fr_3fr]">
      <div className="flex flex-col gap-5">
        <Choices
          title={t("weapons")}
          columns="min-[22rem]:grid-cols-2"
          items={GUN_IDS.map((id) => {
            const open = progress.guns.includes(id);
            return {
              id,
              open,
              name: t(`guns.${id}.name`),
              note: open ? record(id) : t(`guns.${id}.how`),
              inUse: id === progress.gun,
              use: () => updateProgress((before) => ({ ...before, gun: id })),
            };
          })}
        />
        <Choices
          title={t("worlds")}
          columns="min-[22rem]:grid-cols-2"
          items={WORLD_IDS.map((id) => {
            const open = progress.worlds.includes(id);
            const inUse = id === progress.world;
            return {
              id,
              open,
              inUse,
              name: t(`world.${id}.name`),
              note: inUse ? t("inUse") : open ? t("unlocked") : t(`world.${id}.how`),
              swatch: WORLD[id],
              use: () => updateProgress((before) => ({ ...before, world: id })),
            };
          })}
        />
      </div>
      <Choices
        title={t("skins")}
        columns="min-[22rem]:grid-cols-2 xl:grid-cols-3"
        items={SKIN_IDS.map((id) => {
          const open = progress.open.includes(id);
          const inUse = id === progress.skin;
          return {
            id,
            open,
            inUse,
            name: t(`skin.${id}.name`),
            note: inUse ? t("inUse") : open ? t("unlocked") : t(`skin.${id}.how`),
            swatch: SKIN[id],
            use: () => updateProgress((before) => ({ ...before, skin: id })),
          };
        })}
      />
    </div>
  );
}
