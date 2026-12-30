"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { Progress } from "@/aim/progress";
import { updateProgress, useProgress } from "@/aim/store";
import { Pop } from "@/components/island/pop";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

const save = (change: Partial<Progress>) => updateProgress((before) => ({ ...before, ...change }));

/** Os mesmos ajustes do treino de mira, guardados no mesmo lugar. */
export function SoundMenu({ ready }: { ready: boolean }) {
  const t = useTranslations("demos.island.sound");
  const format = useFormatter();
  const { sound, music, soundVolume, musicVolume } = useProgress();
  const Icon = (sound && soundVolume) || (music && musicVolume) ? Volume2 : VolumeX;

  const row = (label: string, on: boolean, setOn: (next: boolean) => void, value: number, setValue: (next: number) => void) => (
    <div className="px-1.5">
      <Switch checked={on} onChange={setOn}>
        {label}
      </Switch>
      <Slider min={0} max={1} step={0.05} value={value} disabled={!on} aria-label={t("volume", { name: label })} aria-valuetext={format.number(value, { style: "percent" })} onChange={setValue} className="w-full disabled:opacity-40" />
    </div>
  );

  return (
    <Pop
      ready={ready}
      className="w-11 justify-center"
      trigger={
        <>
          <Icon aria-hidden className="size-4.5" />
          <span className="sr-only">{t("button")}</span>
        </>
      }
    >
      {row(t("effects"), sound, (value) => save({ sound: value }), soundVolume, (value) => save({ soundVolume: value }))}
      {row(t("music"), music, (value) => save({ music: value }), musicVolume, (value) => save({ musicVolume: value }))}
      <p className="px-1.5 pb-1 pt-1 text-xs text-pretty text-soft">{t("shared")}</p>
    </Pop>
  );
}
