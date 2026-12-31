import { createNoise } from "./kit.ts";

/** Sons de ensaio, para os testes: parecem o bastante com os de verdade para o ouvido da banda separar um do outro. */
export function rehearse(kind: "clap" | "claps" | "whistle" | "tune" | "talk" | "question" | "knock" | "held" | "shout", rate = 44100): { samples: Float32Array; loud: number } {
  const noise = createNoise(91);
  const make = (seconds: number, each: (time: number) => number) => Float32Array.from({ length: Math.round(seconds * rate) }, (_, at) => each(at / rate));
  let phase = 0;
  const hit = (time: number, long: number) => (time < 0 ? 0 : Math.min(1, time / 0.001) * Math.exp(-time / long));
  /** Uma vogal: pulsos com brilho nos formantes. */
  const vowel = (hertz: number, [first, second]: number[]) => {
    phase += hertz / rate;
    let sum = 0;
    for (let order = 1; order * hertz < 4200 && order < 30; order++) sum += Math.sin(phase * order * Math.PI * 2) * (Math.exp(-(((order * hertz - first) / 130) ** 2)) + 0.6 * Math.exp(-(((order * hertz - second) / 190) ** 2)) + 0.03);
    return sum;
  };
  const say = (syllables: [from: number, long: number, hertz: number, formants: number[]][], end: number) =>
    make(end, (time) => {
      const now = syllables.find(([from, long]) => time >= from && time < from + long);
      if (!now) return 0;
      const part = (time - now[0]) / now[1];
      return vowel(now[2] * (1 - part * 0.06), now[3]) * Math.sin(Math.min(1, part * 1.05) * Math.PI) ** 0.5 + (part < 0.12 ? noise() * 0.25 : 0);
    });
  const whistle = (notes: [from: number, hertz: number][], end: number) =>
    make(end, (time) => {
      const now = notes.findLast(([from]) => time >= from)!;
      phase += now[1] / rate;
      return Math.sin(phase * Math.PI * 2) * Math.min(1, time * 30, (end - time) * 20) + noise() * 0.015;
    });
  // O estalo da mão é chiado médio; o nó do dedo na madeira é um grave que morre logo.
  if (kind === "clap") return { samples: make(0.14, (time) => (noise() - noise() * 0.4) * hit(time, 0.018)), loud: 0.7 };
  if (kind === "claps") return { samples: make(1.75, (time) => [0, 0.4, 0.8, 1, 1.2, 1.6].reduce((sum, at) => sum + noise() * hit(time - at, 0.016), 0)), loud: 0.6 };
  if (kind === "knock") return { samples: make(0.9, (time) => [0, 0.24, 0.72].reduce((sum, at) => sum + (Math.sin((time - at) * Math.PI * 2 * 142) + 0.4 * Math.sin((time - at) * Math.PI * 2 * 317)) * hit(time - at, 0.03), 0)), loud: 0.45 };
  if (kind === "whistle") return { samples: whistle([[0, 1318]], 0.8), loud: 0.4 };
  if (kind === "tune") return { samples: whistle([[0, 1175], [0.3, 1480], [0.6, 1760], [1.1, 1568]], 1.7), loud: 0.4 };
  if (kind === "talk") return { samples: say([[0, 0.16, 128, [620, 1200]], [0.2, 0.13, 142, [350, 2100]], [0.38, 0.2, 118, [700, 1150]], [0.72, 0.28, 104, [480, 900]]], 1.05), loud: 0.35 };
  if (kind === "question") return { samples: say([[0, 0.2, 196, [400, 2000]], [0.27, 0.16, 220, [700, 1200]], [0.5, 0.34, 294, [520, 1800]]], 0.9), loud: 0.4 };
  if (kind === "shout") return { samples: say([[0, 0.42, 330, [850, 1500]]], 0.45), loud: 0.95 };
  return { samples: make(1.9, (time) => vowel(174.6 * (1 + Math.sin(time * 33) * 0.004), [520, 980]) * Math.min(1, time * 14, (1.9 - time) * 10)), loud: 0.3 };
}
