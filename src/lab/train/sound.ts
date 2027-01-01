import { createBank, type Recipe } from "../audio/bank";
import { createCarpet, type Carpet } from "../audio/carpet";
import { playClip } from "../audio/clips";
import { bass, clap, crash, hat, kick, knock, organ, pad, shaker, stab } from "../audio/club";
import { createDesk } from "../audio/desk";
import { breeze } from "../audio/speaker";
import { BAR, stepSeconds } from "../audio/transport";
import { createFilter, createNoise } from "../band/kit";
import { hertzOf } from "../pitch";
import type { Place, Route } from "./route";
import type { Mark } from "./xray";
import { bpmOf, filterOf, mixAt, RAILS, tuneOf, type Mix, type Ride } from "./score";

/** Roda em emenda de trilho: um baque de madeira e ferro, com o vagão ressoando por baixo. */
const wheel = (high: boolean): Recipe => {
  const iron = knock(high ? [[132, 1, 0.07], [418, 0.5, 0.03], [1240, 0.26, 0.018], [2870, 0.12, 0.009]] : [[74, 1, 0.12], [196, 0.6, 0.05], [655, 0.3, 0.02], [1730, 0.14, 0.01]], { drop: 0.5, noise: 0.3, long: 0.42 });
  return (rate) => {
    const [out, noise, dull] = [iron(rate) as Float32Array, createNoise(high ? 5 : 9), createFilter(rate, 520)];
    return out.map((value, at) => value * 0.85 + dull(noise()) * 0.5 * Math.exp((-at / rate) * 13));
  };
};
/** Lâmina de metal com pedal: duas ondas, uma torcendo a outra. */
const blade =
  (note: number, { long = 2.2, bite = 2.1, ratio = 3.5 } = {}): Recipe =>
  (rate) => {
    const angle = (Math.PI * 2 * hertzOf(note)) / rate;
    return Float32Array.from({ length: Math.round(rate * long) }, (_, at) => {
      const time = at / rate;
      return Math.sin(at * angle + Math.sin(at * angle * ratio) * bite * Math.exp(-time * 9)) * 0.7 * Math.min(1, time / 0.002) * Math.exp(-time * 2.4) * Math.min(1, (long - time) / 0.1);
    });
  };
/** O apito: cinco tubos de ar que sobem juntos até a nota. */
const horn: Recipe = (rate) => {
  const notes = [62, 65, 69, 72, 76];
  const soft = createFilter(rate, 1700);
  const noise = createNoise(13);
  const phases = notes.map(() => 0);
  return Float32Array.from({ length: Math.round(rate * 2.3) }, (_, at) => {
    const time = at / rate;
    const rise = 1 - 0.05 * Math.exp(-time * 11) - 0.03 * Math.max(0, time - 1.7);
    const air = Math.min(1, time / 0.09) * Math.min(1, Math.max(0, (2.25 - time) / 0.5));
    const sum = notes.reduce((all, note, which) => {
      phases[which] += (hertzOf(note) * rise * (1 + which * 0.0011)) / rate;
      const turn = phases[which] * Math.PI * 2;
      return all + Math.sin(turn) + Math.sin(turn * 2) * 0.55 + Math.sin(turn * 3) * 0.3;
    }, 0);
    return soft(Math.tanh(sum * 0.3) + noise() * 0.12) * air * 0.6;
  });
};
const TICKS = [0.5, 0.16, 0.3, 0.2, 0.46, 0.14, 0.34, 0.22, 0.5, 0.16, 0.28, 0.24, 0.44, 0.18, 0.36, 0.28];

export type Heard = { /** O compasso que se ouve, com fração. */ bar: number; /** Quanto faz desde a última batida de roda, em segundos. */ jolt: number; mix: Mix | null };

export function createCarriage(route: Route, seed: number, ride: () => Ride, { onPlace }: { onPlace(place: Place): void }) {
  const tune = tuneOf(seed);
  const desk = createDesk({ volume: 0.55, limitAt: -12, roomy: true, room: 2.6, wet: 0.5 });
  const KIT = {
    low: wheel(false),
    high: wheel(true),
    kick: kick({ long: 0.3, click: 0.18 }),
    hat: hat(),
    open: hat({ long: 0.14, low: 7000 }),
    clap: clap({ tone: 1100 }),
    shaker: shaker(),
    crash: crash(),
    bass: bass(36, { bite: 0.32 }),
    pad: pad([60], { seconds: 5, cut: 1500, air: 0.05 }),
    blade: blade(72),
    bell: blade(84, { long: 1.4, bite: 1.1, ratio: 2 }),
    horn,
    // Cada acorde é uma amostra só: órgão no ataque, serras por baixo.
    ...Object.fromEntries(tune.chords.flatMap(({ notes }, at) => [[`organ${at}`, organ(notes, { long: 0.8, fall: 5 })], [`stab${at}`, stab(notes, { open: 3400, shut: 500, pace: 11, long: 0.9, fall: 4 })]])),
  } as Record<string, Recipe>;
  let gone = false;
  let kit: Record<string, AudioBuffer> | null = null;
  let board: ReturnType<typeof wire> | null = null;
  let carpet: Carpet | null = null;
  let now: Mix | null = null;
  let place: Place = "fields";
  const jolts: number[] = [];
  /** O que já foi marcado, para o raio X: as últimas notas e as que ainda vão soar. */
  const marks: Mark[] = [];
  const ready = createBank(KIT, { live: () => !gone }).then((bank) => void (kit = bank));

  function wire() {
    const { audio, out, room } = desk.wake();
    const gain = (value: number, ...to: AudioNode[]) => {
      const node = audio.createGain();
      node.gain.value = value;
      to.forEach((one) => node.connect(one));
      return node;
    };
    // O vidro da janela: tudo que é música passa por ele.
    const glass = audio.createBiquadFilter();
    glass.type = "lowpass";
    glass.Q.value = 0.9;
    glass.frequency.value = filterOf(ride().open);
    glass.frequency.automationRate = "k-rate";
    const tube = gain(0.12, room);
    glass.connect(out);
    glass.connect(tube);
    const pump = gain(1, glass);
    const drums = gain(1, glass);
    const echo = audio.createDelay(1.2);
    const dark = audio.createBiquadFilter();
    dark.type = "lowpass";
    dark.frequency.value = 2600;
    echo.connect(dark);
    dark.connect(gain(0.46, echo));
    dark.connect(gain(0.8, glass));
    const lead = gain(1, pump, gain(0.4, echo), gain(0.5, room));
    // Os trilhos e o tempo lá fora não passam pelo filtro: são do mundo, e não da música.
    const rails = gain(1, out, gain(0.16, room));
    const wind = breeze({ audio, out }, "bandpass", 480, 0.6);
    const shower = breeze({ audio, out }, "highpass", 3200, 0.4);
    const roll = breeze({ audio, out: rails }, "lowpass", 190, 0.8);
    return { audio, room, out, glass, tube, pump, drums, echo, lead, rails, wind, shower, roll };
  }
  const hit = (name: string, to: AudioNode, at: number, loud: number, rate = 1) => {
    if (!kit?.[name] || !board || loud <= 0.004) return null;
    marks.push({ name, at, loud, high: Math.max(-1, Math.min(1, Math.log2(rate))) });
    if (marks.length > 260) marks.splice(0, 60);
    return playClip(board.audio, kit[name], to, at, loud, rate);
  };
  /** O que a pessoa mexe chega ao som a cada semicolcheia, sem degrau. */
  const lean = (at: number, { speed, rain, open }: Ride) => {
    if (!board || !now) return;
    board.glass.frequency.setTargetAtTime(Math.min(18_000, filterOf(open, now.tube)), at, 0.09);
    board.tube.gain.setTargetAtTime(now.tube ? 0.9 : 0.12 + (1 - open) * 0.06, at, 0.15);
    board.wind.gain.gain.setTargetAtTime((0.008 + open * 0.085) * (0.35 + speed), at, 0.25);
    board.wind.filter.frequency.setTargetAtTime(360 + speed * 520 + open * 260, at, 0.3);
    board.shower.gain.gain.setTargetAtTime(now.tube ? 0 : rain ** 1.3 * (0.018 + open * 0.05), at, 0.3);
    board.roll.gain.gain.setTargetAtTime((0.1 + speed * 0.2) * (now.tube ? 1.7 : 1), at, 0.3);
  };

  const onStep = (step: number, at: number) => {
    if (!board || !kit || !desk.transport) return;
    const { pump, drums, lead, rails } = board;
    const wish = ride();
    const bar = Math.floor(step / BAR);
    const spot = step % BAR;
    if (spot === 0) {
      const stretch = route.at(bar);
      const before = now;
      if (stretch.place !== place || !now) onPlace((place = stretch.place));
      now = mixAt(bar, place, wish);
      // O trem acelera e freia aos poucos, de compasso em compasso.
      const to = bpmOf(wish.speed);
      if (Math.abs(to - desk.transport.bpm) > 0.4) desk.transport.bpm += Math.max(-4, Math.min(4, to - desk.transport.bpm));
      board.echo.delayTime.setTargetAtTime(stepSeconds(desk.transport.bpm) * 3, at, 0.2);
      // A saída do túnel é a virada.
      if (before?.tube && !now.tube) hit("crash", drums, at, 0.34);
      carpet?.lay(at, tune.chords[bar % 4].notes, now.pad * 0.15, stepSeconds(desk.transport.bpm) * BAR, 0.22);
    } else if (now) now = { ...mixAt(bar, place, wish) };
    if (!now) return;
    lean(at, wish);
    const pace = stepSeconds(desk.transport.bpm);
    const index = bar % 4;
    const stretch = route.at(bar);
    const last = bar === stretch.from + stretch.bars - 1;
    for (const [from, force, high] of RAILS) {
      if (Math.floor(from) !== spot) continue;
      const time = at + (from - spot) * pace;
      hit(high ? "high" : "low", rails, time, force * now.rails * (0.34 + wish.speed * 0.14), 0.95 + Math.random() * 0.07);
      if (force > 0.6) jolts.push(time);
    }
    // No fim do túnel a banda inteira prende a respiração.
    const hush = now.tube && last && spot >= 14;
    if (!hush && (now.half ? spot % 8 === 0 : spot % 4 === 0) && now.kick) {
      hit("kick", drums, at, 0.72 * now.kick);
      pump.gain.setValueAtTime(1 - 0.68 * now.kick, at);
      pump.gain.linearRampToValueAtTime(1, at + pace * 3.2);
    }
    const lilt = 0.88 + Math.random() * 0.24;
    if (spot % 2 === 0 || now.fast) hit("hat", drums, at, TICKS[spot] * 0.3 * now.hat * lilt);
    if (spot % 4 === 2) hit("open", drums, at, 0.2 * now.open);
    if (now.fast && spot % 2) hit("shaker", drums, at, 0.1 * now.hat * lilt);
    if (spot === 4 || spot === 12) hit("clap", drums, at, 0.36 * now.clap);
    // A entrada do túnel e a saída dele se anunciam.
    if (last && now.tube && spot >= 8) hit("clap", drums, at, ((spot - 7) / 9) * 0.16 * (hush ? 0 : 1), 1 + (spot - 8) * 0.02);
    const { root } = tune.chords[index];
    for (const [from, up, long] of tune.bass) {
      if (from !== spot || !now.bass) continue;
      const note = 28 + ((root - 28 + 120) % 12) + up;
      const played = hit("bass", pump, at, 0.5 * now.bass, 2 ** ((note - 36) / 12));
      played?.gain.gain.setTargetAtTime(0, at + long * pace, 0.03);
    }
    for (const [from, long, force] of tune.comp) {
      if (from !== spot || !now.comp) continue;
      const bright = (bar >> 3) % 2;
      const played = hit(`${bright ? "stab" : "organ"}${index}`, lead, at, force * now.comp * (bright ? 0.3 : 0.26));
      played?.gain.gain.setTargetAtTime(0, at + long * pace, 0.06);
    }
    if (now.lead) {
      // A frase fala em dois compassos e se cala nos dois seguintes.
      const phrase = tune.leads[(bar >> 2) % tune.leads.length];
      const where = (bar % 4) * BAR + spot;
      for (const { step: from, note, force } of phrase) if (from === where) hit("blade", lead, at, force * 0.36 * now.lead, 2 ** ((note - 72) / 12));
    }
    if (now.drops && Math.random() < now.drops * (spot % 2 ? 0.2 : 0.42)) hit("bell", lead, at, (0.05 + Math.random() * 0.09) * (0.5 + now.drops * 0.5), 2 ** ((tune.drops[Math.floor(Math.random() * 5)] - 84) / 12));
    while (jolts.length > 12) jolts.shift();
  };

  return {
    ready,
    tune,
    /** Chamar dentro de um clique, toque ou tecla. */
    wake() {
      board ??= wire();
      desk.wake();
      if (!kit || desk.transport) return;
      carpet ??= createCarpet(board.audio, kit.pad, board.pump);
      desk.run({ bpm: bpmOf(ride().speed), swing: 0.16, onStep });
    },
    get playing() {
      return !!desk.transport;
    },
    horn() {
      if (!board || !desk.now) return;
      // O apito entra no tom e respeita a janela.
      const { glass, room, audio } = board;
      const seat = audio.createGain();
      seat.connect(glass);
      seat.connect(room);
      hit("horn", seat, audio.currentTime + 0.01, 0.3, 2 ** ((((tune.tonic + 3) % 12) - 2 - (tune.tonic > 7 ? 12 : 0)) / 12))?.source.addEventListener("ended", () => seat.disconnect());
    },
    look(): Heard {
      const audio = desk.now?.audio;
      if (!audio || !desk.transport) return { bar: -1, jolt: 9, mix: null };
      const heard = audio.currentTime - (audio.outputLatency || audio.baseLatency || 0);
      const passed = jolts.filter((at) => at <= heard);
      return { bar: Math.max(0, desk.transport.heard / BAR), jolt: passed.length ? heard - Math.max(...passed) : 9, mix: now };
    },
    /** As notas marcadas e a hora que se ouve agora, no relógio da placa. */
    score() {
      const audio = desk.now?.audio;
      if (!audio || !desk.transport) return null;
      const now = audio.currentTime - (audio.outputLatency || audio.baseLatency || 0);
      const long = stepSeconds(desk.transport.bpm) * BAR;
      return { now, marks, bar: { long, from: now - ((desk.transport.heard / BAR) % 1) * long } };
    },
    stop() {
      gone = true;
      desk.stop();
    },
  };
}
export type Carriage = ReturnType<typeof createCarriage>;
