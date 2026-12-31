"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useStill } from "@/components/lab/use-tone";
import { EXPERIMENTS, type ExperimentId } from "@/lab/experiments";
import { advance, boxOf, holds, type Box } from "@/lab/letters/physics";
import { createLoop, onSize } from "@/lab/loop";
import { createSpeaker } from "@/lab/audio/speaker";
import { trailStore } from "@/lab/trail";

/** O que cada experimento deixa: largura, altura e o desenho, em um quadro de 100 por 100. */
const THINGS: Record<ExperimentId, readonly [number, number, ReactNode]> = {
  letters: [84, 84, <g key="a"><path d="M8 92 36 8h28l28 84H68l-5-17H37l-5 17z" fill="#ffcf24" stroke="#1b1402" strokeWidth="4" strokeLinejoin="round" /><circle cx="40" cy="42" r="12" fill="#fff" stroke="#1b1402" strokeWidth="3" /><circle cx="62" cy="42" r="12" fill="#fff" stroke="#1b1402" strokeWidth="3" /><circle cx="43" cy="45" r="5" fill="#1b1402" /><circle cx="65" cy="45" r="5" fill="#1b1402" /></g>],
  window: [104, 78, <g key="b"><path d="M4 58h92L78 88H22z" fill="#f26b4e" /><path d="M50 8v50H14z" fill="#fff4e3" /><path d="M54 18v40h30z" fill="#fbc48c" /><path d="M4 58h92l-6 10H10z" fill="#a8301a" /></g>],
  shadows: [46, 104, <g key="c"><path d="M50 2q17 20 0 34Q33 22 50 2z" fill="#ffb020" /><path d="M50 16q7 9 0 17-7-8 0-17z" fill="#fff3c9" /><path d="M49 34h3v10h-3z" fill="#2a1406" /><path d="M32 44h36v50H32z" fill="#f4e5c8" /><path d="M32 44h12v24q-6 6-12 0z" fill="#fffaf0" /><path d="M20 92h60v7H20z" fill="#8a5a1c" /></g>],
  liquid: [86, 74, <g key="d"><path d="M10 62C2 32 30 10 54 14s44 24 36 50-70 30-80-2z" fill="#8d95a8" /><path d="M20 54c-3-20 16-34 34-31-20 5-28 17-29 33z" fill="#fff" /><path d="M42 82c20 4 38-4 42-22-10 10-24 14-42 22z" fill="#c9b8ff" /></g>],
  whistle: [108, 66, <g key="e" transform="translate(-4 -14) scale(0.52)"><path d="M150 104Q104 46 44 40q46 30 66 68zM112 106Q70 98 20 74q34 30 58 36-32 6-62 24 52 2 100-18zM196 108q-24-20-62-12-24 4-32 14 44 26 94-2z" fill="#2a37b8" /><path d="M194 110q-18 14-32 8 12-10 32-8z" fill="#ff5327" /></g>],
  sky: [104, 70, <g key="f"><circle cx="50" cy="50" r="27" fill="#f5c55f" /><path d="M24 44q26 8 52-2M23 54q28 10 54 0" stroke="#d99a32" strokeWidth="4" fill="none" /><path d="M24 58C4 72 0 78 6 80c14 4 80-28 88-44 2-6-6-6-20-2" fill="none" stroke="#0f5fc4" strokeWidth="6" strokeLinecap="round" /></g>],
  blink: [98, 58, <g key="g"><path d="M4 50Q50 2 96 50 50 98 4 50z" fill="#f3efe4" stroke="#3b4148" strokeWidth="5" /><circle cx="50" cy="50" r="22" fill="#e09a2b" /><circle cx="50" cy="50" r="10" fill="#1c2024" /><circle cx="57" cy="43" r="5" fill="#fff" /></g>],
  band: [84, 84, <g key="h"><circle cx="50" cy="50" r="44" fill="#ff3d8b" /><circle cx="35" cy="38" r="6" fill="#111" /><circle cx="65" cy="38" r="6" fill="#111" /><ellipse cx="50" cy="66" rx="17" ry="18" fill="#111" /><path d="M38 76q12-9 24 0-12 14-24 0z" fill="#ffd400" /></g>],
  typing: [74, 74, <g key="i"><circle cx="50" cy="52" r="45" fill="#0f1210" /><circle cx="50" cy="48" r="42" fill="none" stroke="#c9c2ae" strokeWidth="6" /><path d="M36 66V32h7l15 21V32h7v34h-7L43 45v21z" fill="#c6ff3a" /></g>],
  antipode: [86, 86, <g key="j"><circle cx="50" cy="50" r="44" fill="#1c3fd6" /><path d="M30 14q18-2 22 10t-10 16-6 16-20-2-8-22 22-18zM60 52q16-6 24 4t-8 24-18 2-6-20 8-10z" fill="#eaf0ff" /><path d="M50 2v96" stroke="#ff4a1c" strokeWidth="4" strokeDasharray="7 6" /></g>],
  pond: [108, 56, <g key="k"><path d="M4 50Q34 14 70 42q16-18 28-18-8 14-8 26t8 26q-14 0-28-18Q34 86 4 50z" fill="#fffaf0" /><path d="M24 34q14-10 24 0t-4 20-22-4-2-14zM60 40q12 0 14 10T60 64q-8-10 0-24z" fill="#e2391b" /><circle cx="16" cy="47" r="3" fill="#111" /></g>],
  conductor: [116, 34, <g key="l"><path d="M34 47 98 50l-64 5z" fill="#fff" stroke="#d8cbb2" strokeWidth="1.5" /><path d="M4 50q2-14 16-12t18 12-16 13S6 62 4 50z" fill="#8e1b22" /><path d="M12 45q4-4 10-3" stroke="#e58a8f" strokeWidth="3" fill="none" strokeLinecap="round" /></g>],
  slit: [58, 98, <g key="m"><path d="M26 10h48q0 26-20 40 20 14 20 40H26q0-26 20-40Q26 36 26 10z" fill="#fff6c2" stroke="#26231a" strokeWidth="4" /><path d="M34 28h32q-4 12-16 20-12-8-16-20zM32 88q4-16 18-22 14 6 18 22z" fill="#e8b500" /><path d="M18 2h64v10H18zM18 88h64v10H18z" fill="#26231a" /></g>],
  safe: [92, 76, <g key="n"><path d="M10 8l24 20q16-6 32 0L90 8q6 26 0 46Q80 92 50 92T10 54Q4 34 10 8z" fill="#17181a" /><ellipse cx="33" cy="52" rx="10" ry="11" fill="#e9c75a" /><ellipse cx="67" cy="52" rx="10" ry="11" fill="#e9c75a" /><path d="M31 43h4v18h-4zM65 43h4v18h-4z" fill="#17181a" /><path d="M45 68h10l-5 6z" fill="#d88" /></g>],
  breath: [66, 108, <g key="o"><path d="M50 44q8 30-4 54" stroke="#6b8f4e" strokeWidth="5" fill="none" strokeLinecap="round" />{Array.from({ length: 16 }, (_, at) => { const [x, y] = [Math.cos((at / 8) * Math.PI), Math.sin((at / 8) * Math.PI)]; return <g key={at}><path d={`M50 34L${(50 + x * 26).toFixed(1)} ${(34 + y * 26).toFixed(1)}`} stroke="#c8d3c0" strokeWidth="2" /><circle cx={(50 + x * 28).toFixed(1)} cy={(34 + y * 28).toFixed(1)} r="5" fill="#fff" stroke="#c8d3c0" strokeWidth="1" /></g>; })}<circle cx="50" cy="34" r="6" fill="#8a6b3a" /></g>],
  colour: [88, 88, <g key="p">{["#e4572e", "#f3a712", "#3a7d5d", "#2e5eaa"].map((ink, at) => <path key={ink} d="M40 14h22q4 0 4 4v72q0 6-6 6H42q-6 0-6-6V18q0-4 4-4z" fill={ink} transform={`rotate(${at * 21 - 36} 51 88)`} />)}<circle cx="51" cy="86" r="4" fill="#fff" /></g>],
  floor: [80, 80, <g key="q"><circle cx="50" cy="52" r="40" fill="#fff1d0" stroke="#7a2415" strokeWidth="3" /><path d="M12 40q38 12 76 0M10 58q40 14 80 0M18 76q32 10 64 0M34 16q-12 36 0 73M66 16q12 36 0 73M50 12v80" fill="none" stroke="#c9713f" strokeWidth="2.500" /><path d="M46 4h8v10h-8z" fill="#7a2415" /></g>],
  reply: [104, 58, <g key="r" strokeLinecap="round" fill="none"><path d="M6 66H16C28 66 26 36 38 36H50" stroke="#24123a" strokeWidth="9" /><path d="M50 36C62 36 60 60 72 60C84 60 82 30 94 30" stroke="#cf3f12" strokeWidth="9" /><circle cx="6" cy="66" r="4" fill="#24123a" stroke="#24123a" strokeWidth="6" /><circle cx="94" cy="30" r="4" fill="#cf3f12" stroke="#cf3f12" strokeWidth="6" /></g>],
  booth: [84, 84, <g key="s"><circle cx="50" cy="50" r="46" fill="#2b1710" /><g fill="none" strokeWidth="6" strokeLinecap="round"><circle cx="50" cy="50" r="38" stroke="#e8a92c" strokeDasharray="10 20" /><circle cx="50" cy="50" r="28" stroke="#d9593a" strokeDasharray="18 11" /><circle cx="50" cy="50" r="19" stroke="#6fa9bd" strokeDasharray="8 12" /></g><circle cx="50" cy="50" r="10" fill="#fff6e3" /><circle cx="50" cy="50" r="2.5" fill="#2b1710" /></g>],
  body: [70, 100, <g key="s" strokeLinecap="round" strokeLinejoin="round">{[["#ffc94d", 12], ["#ff8a1f", 6], ["#e8420c", 0]].map(([ink, x]) => <g key={ink} transform={`translate(${x} 0)`} stroke={ink as string} fill={ink as string}><circle cx="44" cy="13" r="7" stroke="none" /><path d="M35 30L20 22 12 6M53 30l15 4 8-16" strokeWidth="7" fill="none" /><path d="M36 30h16l-4 18 3 12H37l3-12z" strokeWidth="6" /><path d="M40 60L28 76l6 18M48 60l14 14-2 20" strokeWidth="9" fill="none" /></g>)}</g>],
};
const NOTES = [0, 2, 4, 7, 9, 12, 14, 16];

/** A caixa que só aparece para quem mexeu em bastante coisa. Dá para sacudir, jogar e esvaziar. */
export default function Keepsakes({ used, titles }: { used: readonly ExperimentId[]; titles: Record<ExperimentId, string> }) {
  const t = useTranslations("lab.gallery.box");
  const host = useRef<HTMLDivElement>(null);
  const still = useStill();
  const [last, setLast] = useState<ExperimentId | null>(null);
  const world = useRef<{ press(x: number, y: number): void; move(x: number, y: number): void; release(): ExperimentId | null; shake(): void } | null>(null);
  const whole = used.length === EXPERIMENTS.length;
  const key = used.join();

  useEffect(() => {
    const node = host.current!;
    const ids = key.split(",") as ExperimentId[];
    const speaker = createSpeaker(0.5);
    let [width, height, fit] = [1, 1, 1];
    let boxes: (Box & { id: ExperimentId; node: HTMLElement; note: number })[] = [];
    let struck = 0;
    const ring = (note: number, loud: number) => {
      const sound = speaker.now;
      if (!sound || sound.audio.currentTime - struck < 0.04) return;
      const at = (struck = sound.audio.currentTime);
      const gain = sound.audio.createGain();
      gain.gain.setValueAtTime(loud, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      const voice = sound.audio.createOscillator();
      voice.type = "triangle";
      voice.frequency.value = 262 * 2 ** (NOTES[note % NOTES.length] / 12);
      voice.connect(gain).connect(sound.out);
      voice.start(at);
      voice.stop(at + 0.5);
    };
    const step = (seconds: number) => advance(boxes, { left: 0, right: width, floor: height }, 2200, seconds, (box, speed) => ring((box as (typeof boxes)[number]).note, Math.min(0.3, speed / 3200)));
    const place = () => boxes.forEach(({ x, y, hw, hh, angle, node: thing }) => (thing.style.transform = `translate(${x - hw}px, ${y - hh}px) rotate(${angle}rad)`));
    const unsize = onSize(node, (w, h) => {
      const before = width;
      [width, height] = [w, h];
      fit = Math.min(1, Math.max(0.6, w / 900));
      if (boxes.length) boxes.forEach((box) => (box.x *= w / before));
      else
        boxes = ids.map((id, at) => {
          const [wide, tall] = THINGS[id];
          const thing = node.children[at] as HTMLElement;
          return { ...boxOf(w * (0.08 + (0.84 * ((at * 7) % ids.length)) / ids.length), still ? h * 0.4 : -80 - at * 60, (wide * fit) / 2, (tall * fit) / 2), angle: ((at * 13) % 7) / 7 - 0.5, bounce: 0.25, grip: 0.5, id, node: thing, note: at };
        });
      boxes.forEach(({ hw, hh, node: thing }) => Object.assign(thing.style, { width: `${hw * 2}px`, height: `${hh * 2}px`, visibility: "visible" }));
      if (still) for (let at = 0; at < 240; at++) step(1 / 60);
      place();
    });
    let grab: { box: (typeof boxes)[number]; dx: number; dy: number; far: number } | null = null;
    const mouse = { x: 0, y: 0 };
    const loop = createLoop({
      step(seconds) {
        if (!seconds) return;
        if (grab) {
          const { box, dx, dy } = grab;
          box.vx = (mouse.x - dx - box.x) * 16;
          box.vy = (mouse.y - dy - box.y) * 16;
          box.spin *= 0.9;
        }
        step(seconds);
        // Quem foi jogado para fora por cima volta a cair dentro.
        for (const box of boxes) if (box.y > height + 200) Object.assign(box, { y: -100, vy: 0 });
        place();
      },
    });
    world.current = {
      press(x, y) {
        speaker.wake();
        Object.assign(mouse, { x, y });
        const box = [...boxes].reverse().find((one) => holds(one, x, y, 8));
        grab = box ? { box, dx: x - box.x, dy: y - box.y, far: 0 } : null;
      },
      move(x, y) {
        if (grab) grab.far += Math.hypot(x - mouse.x, y - mouse.y);
        Object.assign(mouse, { x, y });
      },
      release() {
        const held = grab;
        grab = null;
        if (!held) return null;
        if (held.far < 8) Object.assign(held.box, { vy: -620, spin: 3 });
        return held.box.id;
      },
      shake() {
        speaker.wake();
        for (const box of boxes) Object.assign(box, { vx: box.vx + (Math.random() - 0.5) * 900, vy: -400 - Math.random() * 500, spin: (Math.random() - 0.5) * 12 });
      },
    };
    return () => {
      loop.stop();
      unsize();
      speaker.stop();
      world.current = null;
    };
  }, [key, still]);

  const at = ({ clientX, clientY, currentTarget }: React.PointerEvent) => {
    const { left, top } = currentTarget.getBoundingClientRect();
    return [clientX - left, clientY - top] as const;
  };
  return (
    <section aria-labelledby="achados" className="mt-10 overflow-hidden rounded-[1.75rem] border border-line bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-5 pt-5 sm:px-6">
        <div>
          <h2 id="achados" className="text-2xl">
            {t("title")}
          </h2>
          <p className="mt-1 max-w-[34rem] text-soft">{t(whole ? "whole" : "text")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => world.current?.shake()} className="button button-quiet min-h-11 px-4.5 text-[0.9375rem]">
            {t("shake")}
          </button>
          <button type="button" onClick={trailStore.clear} className="button min-h-11 px-4.5 text-[0.9375rem] hover:bg-raised">
            {t("empty")}
          </button>
        </div>
      </div>
      <div
        ref={host}
        role="img"
        aria-label={t("scene", { list: used.map((id) => titles[id]).join(", ") })}
        className="relative h-64 touch-pan-y overflow-hidden"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          world.current?.press(...at(event));
        }}
        onPointerMove={(event) => world.current?.move(...at(event))}
        onPointerUp={() => setLast(world.current?.release() ?? null)}
        onPointerCancel={() => world.current?.release()}
      >
        {used.map((id) => (
          <svg key={id} viewBox={`${50 - (50 * THINGS[id][0]) / Math.max(THINGS[id][0], THINGS[id][1])} ${50 - (50 * THINGS[id][1]) / Math.max(THINGS[id][0], THINGS[id][1])} ${(100 * THINGS[id][0]) / Math.max(THINGS[id][0], THINGS[id][1])} ${(100 * THINGS[id][1]) / Math.max(THINGS[id][0], THINGS[id][1])}`} className="invisible absolute left-0 top-0 cursor-grab overflow-visible">
            {THINGS[id][2]}
          </svg>
        ))}
      </div>
      <p role="status" className="px-5 py-3 text-[0.9375rem] tabular-nums text-soft sm:px-6">
        {last ? t("from", { title: titles[last] }) : t("count", { count: used.length, total: EXPERIMENTS.length })}
      </p>
    </section>
  );
}
