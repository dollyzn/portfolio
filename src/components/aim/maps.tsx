"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import type { Engine } from "@/aim/engine";
import { SECRETS, WORLD_IDS, type Progress, type SecretId, type WorldId } from "@/aim/progress";
import { updateProgress, useProgress } from "@/aim/store";
import { cn } from "@/lib/utils";

/** O que se esconde em cada cenário o ano todo. Os de festa são surpresa. */
const HIDDEN: Record<WorldId, SecretId[]> = { sala: ["bloco", "fuga", "bomba", "telefone"], mar: ["leviata"], blocos: ["criatura"], cidade: ["ovni", "longe", "pipo"], pista: [], estacao: ["organismo"] };
const found = (progress: Progress, id: SecretId) => {
  const { worlds, skins } = SECRETS[id];
  return worlds.every((world) => progress.worlds.includes(world)) && skins.every((skin) => progress.open.includes(skin));
};

export function Maps({ engine }: { engine: Engine | null }) {
  const t = useTranslations("aim");
  const progress = useProgress();
  return (
    <section aria-labelledby="cenarios" className="pointer-events-auto w-full tall:mt-auto tall:min-h-0 tall:overflow-y-auto wide:self-end">
      <h2 id="cenarios" className="sr-only">
        {t("worlds")}
      </h2>
      <ul className="grid grid-cols-2 gap-2.5 wide:grid-cols-6 wide:gap-3">
        {WORLD_IDS.map((id) => {
          const open = progress.worlds.includes(id);
          const secrets = HIDDEN[id];
          const known = secrets.filter((secret) => found(progress, secret)).length;
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={id === progress.world}
                aria-disabled={!open}
                onClick={() => {
                  if (!open) return;
                  engine?.tick();
                  updateProgress((before) => ({ ...before, world: id }));
                }}
                className="game-slot group flex h-full w-full flex-col items-stretch justify-start overflow-hidden text-left"
              >
                <span aria-hidden className="relative block aspect-video overflow-hidden bg-[#14171d]">
                  <Image
                    src={`/mira/${id}.webp`}
                    alt=""
                    fill
                    sizes="(width >= 64rem) 16vw, 48vw"
                    className={cn("object-cover transition-[scale] duration-500 ease-out-expo", open ? "group-hover:scale-105" : "opacity-35 blur-[3px] grayscale")}
                  />
                  {!open && <Lock className="absolute inset-0 m-auto size-6" />}
                </span>
                <span className="block p-3 leading-snug">
                  <span className="block font-medium wide:xl:text-lg">
                    {t(`world.${id}.name`)}
                    {!open && <span className="sr-only">{t("locked")}</span>}
                  </span>
                  <span className="mt-0.5 block text-sm text-soft">{!open ? t(`world.${id}.how`) : !secrets.length ? t("noSecrets") : t("secrets", { known, total: secrets.length })}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
