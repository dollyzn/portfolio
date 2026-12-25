"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { GUN_IDS } from "@/aim/progress";
import { createSound, type Sound } from "@/aim/sound";

/** Os sons do jogo, um por botão. */
export function Sounds() {
  const t = useTranslations("making.sounds");
  const aim = useTranslations("aim.guns");
  const sound = useRef<Sound | null>(null);
  useEffect(
    () => () => {
      sound.current?.dispose();
      sound.current = null;
    },
    [],
  );
  const buttons: [label: string, play: (sound: Sound) => void][] = [
    ...GUN_IDS.map((id): [string, (sound: Sound) => void] => [aim(`${id}.name`), (sound) => sound.shot(id)]),
    [t("chicken"), (sound) => sound.cluck()],
    [t("ufo"), (sound) => sound.warble()],
    [t("bomb"), (sound) => sound.defused()],
    [t("secret"), (sound) => sound.secret()],
  ];
  return (
    <div role="group" aria-label={t("label")} className="flex flex-wrap gap-2.5">
      {buttons.map(([label, play]) => (
        <button key={label} type="button" onClick={() => play((sound.current ??= createSound()))} className="button button-quiet">
          {label}
        </button>
      ))}
    </div>
  );
}
