"use client";

import { type ReactNode, useState, useSyncExternalStore } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CROSSHAIR, type Crosshair as Look, type Progress } from "@/aim/progress";
import { fromGame, readNumber, SENS_GAMES, toGame, type OtherGame } from "@/aim/sens";
import { updateProgress, useProgress } from "@/aim/store";
import { Crosshair, CROSSHAIR_COLOR } from "@/components/aim/crosshair";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

const save = (change: Partial<Progress>) => updateProgress((before) => ({ ...before, ...change }));

const never = () => () => {};

function Group({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={className}>
      <h2 className="game-title">{title}</h2>
      <div className="divide-y divide-white/10 rounded-lg bg-white/[0.045] px-4">{children}</div>
    </section>
  );
}

const ROW = "flex min-h-15 flex-wrap items-center justify-between gap-x-6 gap-y-1 py-1.5";

/** O número que a pessoa usa no outro jogo. O que ela digita fica como digitou até sair do campo. */
function SensField({ game, sensitivity }: { game: OtherGame; sensitivity: number }) {
  const t = useTranslations("aim.settings");
  const format = useFormatter();
  const [draft, setDraft] = useState<string | null>(null);
  const written = format.number(toGame(game, sensitivity), { maximumFractionDigits: 3 });
  const read = (text: string) => {
    const number = readNumber(text);
    return number === null ? null : fromGame(game, number);
  };
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={t("sensIn", { game: t(`games.${game}`) })}
      aria-invalid={(draft !== null && read(draft) === null) || undefined}
      value={draft ?? written}
      onChange={(event) => {
        setDraft(event.target.value);
        const next = read(event.target.value);
        if (next !== null) save({ sensitivity: next });
      }}
      onBlur={() => setDraft(null)}
      className="game-option h-11 w-24 px-3 text-right text-base tabular-nums aria-invalid:border-danger"
    />
  );
}

export function Settings({ fullscreen }: { fullscreen: { on: boolean; toggle(): void } | null }) {
  const t = useTranslations("aim.settings");
  const aim = useTranslations("aim");
  const format = useFormatter();
  const { sensitivity, sensGame, sameLens, sound, music, soundVolume, musicVolume, vibration, crosshair } = useProgress();
  // O Safari do iPhone não deixa página nenhuma vibrar: lá a chave não aparece.
  const vibrates = useSyncExternalStore(never, () => "vibrate" in navigator, () => false);
  const other: OtherGame = sensGame === "valorant" ? "cs2" : "valorant";
  const percent = (value: number) => format.number(value, { style: "percent" });
  const draw = (change: Partial<Look>) => updateProgress((before) => ({ ...before, crosshair: { ...before.crosshair, ...change } }));

  const range = (label: string, value: number, [min, max, step]: [number, number, number], written: string, onChange: (next: number) => void) => (
    <label className={ROW}>
      {label}
      <span className="flex flex-1 items-center justify-end gap-3">
        <Slider min={min} max={max} step={step} value={value} aria-valuetext={written} onChange={onChange} className="w-full max-w-56 min-w-28" />
        <output className="w-12 text-right tabular-nums text-soft">{written}</output>
      </span>
    </label>
  );
  const volume = (label: string, on: boolean, setOn: (next: boolean) => void, value: number, setValue: (next: number) => void) => (
    <div className={ROW}>
      <Switch checked={on} onChange={setOn}>
        {label}
      </Switch>
      <span className="flex flex-1 items-center justify-end gap-3">
        <Slider min={0} max={1} step={0.05} value={value} disabled={!on} aria-label={t("volume", { name: label })} aria-valuetext={percent(value)} onChange={setValue} className="w-full max-w-56 min-w-28" />
        <output className="w-12 text-right tabular-nums text-soft">{percent(value)}</output>
      </span>
    </div>
  );

  return (
    <div className="game-panel w-full gap-6 wide:w-[34rem] wide:max-w-full">
      <Group title={aim("sensitivity")} className="pointer-coarse:hidden">
        <fieldset className="py-3">
          <legend className="sr-only">{t("sensFrom")}</legend>
          <div className="flex gap-1.5">
            {SENS_GAMES.map((game) => (
              <label key={game} className="game-option relative grid min-h-11 flex-1 cursor-pointer place-items-center px-2 text-center text-[0.9375rem] leading-tight">
                <input type="radio" name="sens-jogo" checked={sensGame === game} onChange={() => save({ sensGame: game })} className="sr-only" />
                {t(`games.${game}`)}
              </label>
            ))}
          </div>
        </fieldset>
        {sensGame === "treino" ? (
          range(aim("sensitivity"), sensitivity, [0.2, 3, 0.1], format.number(sensitivity, { minimumFractionDigits: 1, maximumFractionDigits: 2 }), (value) => save({ sensitivity: value }))
        ) : (
          <>
            <div className={ROW}>
              <div className="min-w-48 flex-1">
                <p>{t("sensIn", { game: t(`games.${sensGame}`) })}</p>
                <p className="text-[0.9375rem] text-soft">{t("sensSame", { game: t(`games.${other}`), value: format.number(toGame(other, sensitivity), { maximumFractionDigits: 3 }) })}</p>
              </div>
              <SensField key={sensGame} game={sensGame} sensitivity={sensitivity} />
            </div>
            <div className={ROW}>
              <Switch checked={sameLens} onChange={(on) => save({ sameLens: on })}>
                {t("sameLens", { game: t(`games.${sensGame}`) })}
              </Switch>
            </div>
          </>
        )}
      </Group>
      <Group title={t("aim")}>
        <div className="flex flex-wrap items-center gap-5 py-4 pointer-coarse:hidden">
          {/* Metade clara, metade escura: dá para ver como a mira fica nos dois. */}
          <div aria-hidden className="isolate grid size-26 flex-none place-items-center rounded-md bg-linear-to-r from-[#cfe3ee] from-50% to-[#1b2230] to-50%">
            <Crosshair look={crosshair} />
          </div>
          <div className="grid min-w-56 flex-1 gap-3">
            <fieldset>
              <legend className="sr-only">{t("shape")}</legend>
              <div className="flex gap-1.5">
                {CROSSHAIR.shapes.map((shape) => (
                  <label key={shape} title={t(`shapes.${shape}`)} className="game-option relative grid size-11 cursor-pointer place-items-center">
                    <input type="radio" name="mira-formato" checked={crosshair.shape === shape} onChange={() => draw({ shape })} className="sr-only" aria-label={t(`shapes.${shape}`)} />
                    <Crosshair look={{ shape, color: "branco", size: 0.8 }} />
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="sr-only">{t("color")}</legend>
              <div className="flex gap-1.5">
                {CROSSHAIR.colors.map((color) => (
                  <label key={color} title={t(`colors.${color}`)} className="game-option relative grid h-9 w-9 cursor-pointer place-items-center">
                    <input type="radio" name="mira-cor" checked={crosshair.color === color} onChange={() => draw({ color })} className="sr-only" aria-label={t(`colors.${color}`)} />
                    <span aria-hidden className="size-4.5 rounded-full" style={{ background: color === "contraste" ? "linear-gradient(90deg, #fff 50%, #000 50%)" : CROSSHAIR_COLOR[color], boxShadow: "0 0 0 1px #ffffff55" }} />
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </div>
        <div className="pointer-coarse:hidden">{range(t("size"), crosshair.size, [0.5, 2, 0.1], percent(crosshair.size), (size) => draw({ size }))}</div>
        <p className="py-4 text-soft pointer-fine:hidden">{t("touch")}</p>
      </Group>
      <Group title={t("sound")}>
        {volume(aim("effects"), sound, (value) => save({ sound: value }), soundVolume, (value) => save({ soundVolume: value }))}
        {volume(aim("music"), music, (value) => save({ music: value }), musicVolume, (value) => save({ musicVolume: value }))}
        {vibrates && (
          <div className={`${ROW} pointer-fine:hidden`}>
            <Switch
              checked={vibration}
              onChange={(on) => {
                save({ vibration: on });
                // Ligou: já sente como é.
                if (on) navigator.vibrate(200);
              }}
            >
              {t("vibration")}
            </Switch>
            <p className="text-sm text-soft">{t("vibrationHelp")}</p>
          </div>
        )}
      </Group>
      {fullscreen && (
        <Group title={t("screen")}>
          <div className={ROW}>
            <Switch checked={fullscreen.on} onChange={fullscreen.toggle}>
              {aim("fill")}
            </Switch>
            <kbd className="text-soft pointer-coarse:hidden">F</kbd>
          </div>
        </Group>
      )}
    </div>
  );
}
