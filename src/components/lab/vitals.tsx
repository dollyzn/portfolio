"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { vitals } from "@/lab/audio/vitals";

/** Só quem abre o painel baixa estes textos: por isso eles não estão com os da página. */
const WORDS = {
  pt: { title: "Diagnóstico do som", empty: "O som ainda não começou.", clear: "Zerar", close: "Recolher", open: "Diagnóstico", sound: "Som", exit: "Fila da placa", voices: "Vozes", lost: "Falhas", late: "Notas atrasadas", clips: "Trechos", missing: "ausentes", ready: "prontos", agenda: "Agenda", peaks: "Pico", screen: "Tela", camera: "Câmera", device: "Aparelho", log: "Últimos problemas", none: "nenhum", now: "agora", most: "máximo", made: "criadas", slack: "folga", worst: "pior atraso", before: "antes do limite", after: "na saída", level: "nível", perSecond: "por segundo", cores: "núcleos", kinds: { slip: "falha", late: "nota atrasada", missing: "trecho ausente" } },
  en: { title: "Sound diagnostics", empty: "Sound has not started yet.", clear: "Reset", close: "Collapse", open: "Diagnostics", sound: "Sound", exit: "Card queue", voices: "Voices", lost: "Dropouts", late: "Late notes", clips: "Clips", missing: "missing", ready: "ready", agenda: "Schedule", peaks: "Peak", screen: "Screen", camera: "Camera", device: "Device", log: "Latest problems", none: "none", now: "now", most: "most", made: "created", slack: "slack", worst: "worst delay", before: "before the limit", after: "at the output", level: "level", perSecond: "per second", cores: "cores", kinds: { slip: "dropout", late: "late note", missing: "missing clip" } },
};
type Row = [name: string, value: string];

const peakOf = (tap: AnalyserNode, data: Float32Array<ArrayBuffer>) => {
  tap.getFloatTimeDomainData(data);
  let peak = 0;
  for (const value of data) peak = Math.max(peak, Math.abs(value));
  return peak;
};

/** O painel de `?diagnostico=1`: números do som para um print de tela. */
export default function Vitals() {
  const words = WORDS[useLocale() === "en" ? "en" : "pt"];
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(true);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    const frames: number[] = [];
    const data = new Float32Array(2048);
    let [before, after, last, frame] = [0, 0, 0, 0];
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (last) frames.push(now - last);
      if (frames.length > 180) frames.shift();
      last = now;
    };
    frame = requestAnimationFrame(tick);
    const listen = setInterval(() => {
      const { taps } = vitals;
      if (taps) [before, after] = [Math.max(before, peakOf(taps.before, data)), Math.max(after, peakOf(taps.after, data))];
    }, 40);
    const show = () => {
      const { audio } = vitals;
      const sorted = frames.toSorted((a, b) => a - b);
      const at = (part: number) => (sorted[Math.floor(sorted.length * part)] ?? 0).toFixed(1);
      const { memory, cores } = { memory: (navigator as { deviceMemory?: number }).deviceMemory, cores: navigator.hardwareConcurrency };
      const found: Row[] = [];
      if (audio) {
        const out = audio.outputLatency ? ` + ${Math.round(audio.outputLatency * 1000)} ms` : "";
        found.push(
          [words.sound, `${audio.state}, ${audio.sampleRate} Hz, ${audio.currentTime.toFixed(0)} s`],
          [words.exit, `${Math.round(audio.baseLatency * 1000)} ms${out}`],
          [words.voices, `${vitals.voices} ${words.now}, ${vitals.mostVoices} ${words.most}, ${vitals.made} ${words.made}`],
          [words.lost, `${vitals.slips} (${Math.round(vitals.lost)} ms)`],
          [words.late, String(vitals.late)],
          [words.agenda, `${Math.round(vitals.ahead)} ms ${words.slack}, ${Math.round(vitals.timer)} ms ${words.worst}`],
          [words.peaks, `${before.toFixed(2)} ${words.before}, ${after.toFixed(2)} ${words.after}`],
        );
        if (vitals.clips !== null) found.push([words.clips, `${Math.round(vitals.clips * 100)}% ${words.ready}, ${vitals.missing} ${words.missing}`]);
      } else found.push([words.sound, words.empty]);
      found.push([words.screen, `${at(0.5)} ms, p95 ${at(0.95)} ms, ${words.level} ${vitals.level}`]);
      if (vitals.readings) found.push([words.camera, `${vitals.readings.toFixed(0)} ${words.perSecond}`]);
      found.push([words.device, `${cores} ${words.cores}${memory ? `, ${memory} GB` : ""}, ${innerWidth}×${innerHeight} @${devicePixelRatio.toFixed(1)}`]);
      found.push([words.log, vitals.troubles.map(({ at, what, ms }) => `${at.toFixed(1)} s ${words.kinds[what]}${ms ? ` ${Math.round(ms)} ms` : ""}`).join("; ") || words.none]);
      setRows(found);
    };
    const paint = setInterval(show, 500);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(listen);
      clearInterval(paint);
    };
  }, [words, turn]);

  const clear = () => {
    Object.assign(vitals, { mostVoices: vitals.voices, made: 0, slips: 0, lost: 0, late: 0, missing: 0, timer: 0, troubles: [] });
    setTurn((now) => now + 1);
  };
  return (
    <aside aria-label={words.title} className="absolute left-2 top-16 z-4 max-w-[min(23rem,calc(100%-1rem))] rounded-2xl border border-line bg-raised p-3 text-[0.8125rem] leading-snug text-ink">
      {open && (
        <dl className="mb-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 tabular-nums">
          {rows.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-soft">{name}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex gap-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="button button-quiet min-h-11 px-3.5 text-[0.8125rem]">
          {open ? words.close : words.open}
        </button>
        {open && (
          <button type="button" onClick={clear} className="button min-h-11 px-3.5 text-[0.8125rem] hover:bg-surface">
            {words.clear}
          </button>
        )}
      </div>
    </aside>
  );
}
