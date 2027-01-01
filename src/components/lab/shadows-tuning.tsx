"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { TUNING } from "@/lab/shadows/tuning";

type Readings = readonly (Record<string, number> | null | false)[];
/** Só quem abre o painel baixa estes textos. */
const WORDS = {
  pt: { title: "Ajuste das mãos", copy: "Copiar ajustes", copied: "Copiado", none: "nenhuma mão", close: "Recolher", open: "Ajustes", need: "Exigência da pose", margin: "Folga contra troca", hold: "Segundos até virar", keep: "Mínimo para continuar", release: "Segundos até soltar", together: "Distância das duas mãos", fingers: "Dedos: menor treme menos", place: "Mão: menor treme menos", large: "Tamanho perto da luz", soft: "Borda perto da luz" },
  en: { title: "Hand tuning", copy: "Copy settings", copied: "Copied", none: "no hand", close: "Collapse", open: "Tuning", need: "Pose strictness", margin: "Gap against mix-ups", hold: "Seconds to transform", keep: "Least to stay", release: "Seconds to let go", together: "Distance between hands", fingers: "Fingers: lower shakes less", place: "Hand: lower shakes less", large: "Size near the light", soft: "Edge near the light" },
};
type Knob = { name: Exclude<keyof (typeof WORDS)["pt"], "title" | "copy" | "copied" | "none" | "close" | "open">; from: number; to: number; read(): number; write(value: number): void };
const KNOBS: readonly Knob[] = [
  ...(["need", "margin", "hold", "keep", "release", "together"] as const).map((name) => ({ name, from: 0, to: { need: 0.95, margin: 0.4, hold: 1.6, keep: 0.7, release: 1.2, together: 6 }[name], read: () => TUNING.pose[name], write: (value: number) => void (TUNING.pose[name] = value) })),
  ...(["fingers", "place"] as const).map((name) => ({ name, from: 0.3, to: 5, read: () => TUNING.steady[name].still, write: (value: number) => void (TUNING.steady[name].still = value) })),
  { name: "large", from: 1, to: 2.6, read: () => TUNING.depth.large, write: (value) => void (TUNING.depth.large = value) },
  { name: "soft", from: 0.002, to: 0.05, read: () => TUNING.depth.soft, write: (value) => void (TUNING.depth.soft = value) },
];

/** O painel de `?diagnostico=1`: o que a câmera leu de cada mão, e os números para mexer na hora. */
export default function ShadowsTuning({ read }: { read(): Readings }) {
  const words = WORDS[useLocale() === "en" ? "en" : "pt"];
  const [hands, setHands] = useState<Readings>([]);
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [, redraw] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setHands(read()), 150);
    return () => clearInterval(timer);
  });
  return (
    <aside aria-label={words.title} className="absolute right-2 top-16 z-4 max-h-[calc(100%-8rem)] w-[min(19rem,calc(100%-1rem))] overflow-auto rounded-2xl border border-line bg-raised p-3 text-[0.8125rem] leading-snug text-ink">
      {open && (
        <>
          {hands.some(Boolean) ? (
            hands.map(
              (hand, which) =>
                hand && (
                  <p key={which} className="mb-1.5 tabular-nums text-soft">
                    {Object.entries(hand)
                      .map(([name, value]) => `${name} ${Math.abs(value) > 1.01 ? value.toFixed(0) : value.toFixed(2)}`)
                      .join(" · ")}
                  </p>
                ),
            )
          ) : (
            <p className="mb-1.5 text-soft">{words.none}</p>
          )}
          {KNOBS.map(({ name, from, to, read: get, write }) => (
            <label key={name} className="grid grid-cols-[1fr_6rem_2.6rem] items-center gap-2 py-1">
              <span>{words[name]}</span>
              <input
                type="range"
                min={from}
                max={to}
                step={(to - from) / 100}
                value={get()}
                onChange={({ target }) => {
                  write(Number(target.value));
                  redraw((turn) => turn + 1);
                }}
                className="w-full min-w-0 accent-(--accent)"
              />
              <span className="text-right tabular-nums">{get().toFixed(get() < 0.1 ? 3 : 2)}</span>
            </label>
          ))}
        </>
      )}
      <div className="mt-1 flex gap-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="button button-quiet min-h-11 px-3.5 text-[0.8125rem]">
          {open ? words.close : words.open}
        </button>
        {open && (
          <button type="button" onClick={() => void navigator.clipboard.writeText(JSON.stringify(TUNING, null, 2)).then(() => setCopied(true), () => {})} className="button min-h-11 px-3.5 text-[0.8125rem] hover:bg-surface">
            {copied ? words.copied : words.copy}
          </button>
        )}
      </div>
    </aside>
  );
}
