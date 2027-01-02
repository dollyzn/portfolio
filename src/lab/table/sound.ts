import { createBank, type Recipe } from "../audio/bank";
import { playClip } from "../audio/clips";
import { bass, clap, hat, kick, knock, organ, pad, shaker, stab, vowel } from "../audio/club";
import { createDesk } from "../audio/desk";
import { createPiano, loadPiano, type Piano } from "../audio/piano";
import { stepSeconds } from "../audio/transport";
import { BPM, CHORDS, cutOf, pairs, play, SWING, styleOf, talk, type Hit, type Part, type Player } from "./score";

const long = stepSeconds(BPM) * 16;
const KIT = {
  kick: kick({ from: 175, to: 46, long: 0.36, drive: 1.9 }),
  bass: bass(33, { long: 1, bite: 0.42, drive: 1.6 }),
  stab0: stab([...CHORDS[0].notes, 48], { open: 3000, shut: 520, pace: 7, long: 1.1, fall: 3 }),
  stab1: stab([...CHORDS[1].notes, 44], { open: 3000, shut: 520, pace: 7, long: 1.1, fall: 3 }),
  stab2: stab([...CHORDS[2].notes, 53], { open: 3000, shut: 520, pace: 7, long: 1.1, fall: 3 }),
  stab3: stab([...CHORDS[3].notes, 43], { open: 3000, shut: 520, pace: 7, long: 1.1, fall: 3 }),
  pad0: pad([...CHORDS[0].notes, 48], { seconds: long, cut: 1100 }),
  pad1: pad([...CHORDS[1].notes, 44], { seconds: long, cut: 1100 }),
  pad2: pad([...CHORDS[2].notes, 53], { seconds: long, cut: 1100 }),
  pad3: pad([...CHORDS[3].notes, 43], { seconds: long, cut: 1100 }),
  hat: hat({ long: 0.03 }),
  open: hat({ long: 0.16, seed: 3 }),
  shaker: shaker(),
  clap: clap(),
  rim: knock([[1720, 1, 0.018], [820, 0.6, 0.03]], { noise: 0.2, long: 0.14 }),
  organ: organ([63], { long: 0.6, fall: 4.6 }),
  voice: vowel(67, { long: 1.1, fall: 2.4 }),
  tap: knock([[310, 1, 0.05], [690, 0.4, 0.03]], { noise: 0.4, long: 0.2 }),
  piano: organ([75], { long: 0.9, fall: 5, bars: [1, 0.35, 0.1, 0.16], drive: 1 }),
} satisfies Record<string, Recipe>;
/** A nota em que cada som foi feito. */
const MADE: Partial<Record<Hit["sound"], number>> = { bass: 33, organ: 63, voice: 67, piano: 75 };
const VOLUME: Record<Hit["sound"], number> = { kick: 0.82, sub: 0.6, bass: 0.5, stab: 0.3, pad: 0.24, hat: 0.13, open: 0.13, shaker: 0.12, clap: 0.3, rim: 0.24, piano: 0.5, organ: 0.24, voice: 0.26 };
/** O quanto cada parte vai para o fundo da sala, antes de contar a distância. */
const WET: Record<Part, number> = { kick: 0.02, bass: 0.04, chords: 0.3, hat: 0.1, piano: 0.34, clap: 0.24, organ: 0.3, voice: 0.5 };

export type Seat = Player & { id: number; /** Em radianos, a partir de como foi apresentado. */ turn: number; /** A distância dos vizinhos é medida nestas contas. */ px: number; py: number; radius: number; /** A borda, ponto a ponto: um lápis é comprido só para dois lados. */ rim: readonly (readonly [number, number])[]; live: boolean };
type Strip = { part: Part; gain: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode; room: GainNode; echo: GainNode; piano: Piano | null };

/** O conjunto: um canal para cada objeto da mesa, todos no mesmo compasso. */
export function createCombo(onHit: (id: number, hit: Hit, at: number) => void) {
  const desk = createDesk({ volume: 0.86, room: 1.7, wet: 0.3, limitAt: -12 });
  let kit: Record<keyof typeof KIT, AudioBuffer> | null = null;
  let live = true;
  let keys: Map<string, AudioBuffer> | null = null;
  let bus: { duck: GainNode; echo: GainNode } | null = null;
  const strips = new Map<number, Strip>();
  let seats: Seat[] = [];
  let links: [number, number][] = [];
  void createBank(KIT, { live: () => live }).then((made) => live && (kit = made));
  // Enquanto o piano desce, um órgão de brinquedo toca no lugar dele.
  loadPiano().then((made) => live && (keys = made)).catch(() => {});

  const wake = () => {
    const place = desk.wake();
    if (bus) return place;
    const { audio, out, room } = place;
    const [duck, send, delay, back, tone] = [audio.createGain(), audio.createGain(), audio.createDelay(1), audio.createGain(), audio.createBiquadFilter()];
    // O eco cai três semicolcheias depois: sempre no tempo, nunca em cima da batida.
    delay.delayTime.value = stepSeconds(BPM) * 3;
    back.gain.value = 0.46;
    tone.type = "lowpass";
    tone.frequency.value = 2100;
    duck.connect(out);
    send.connect(delay).connect(tone).connect(back).connect(delay);
    tone.connect(duck);
    tone.connect(room);
    bus = { duck, echo: send };
    return place;
  };
  const stripOf = ({ id, part }: Seat): Strip => {
    const old = strips.get(id);
    if (old?.part === part) return old;
    old?.gain.disconnect();
    const { audio, out, room: hall } = wake();
    const [gain, filter, pan, room, echo] = [audio.createGain(), audio.createBiquadFilter(), audio.createStereoPanner(), audio.createGain(), audio.createGain()];
    filter.type = "lowpass";
    filter.Q.value = part === "kick" || part === "bass" ? 1.2 : 3.2;
    gain.gain.value = 0;
    room.gain.value = echo.gain.value = 0;
    filter.connect(gain).connect(pan).connect(part === "kick" ? out : bus!.duck);
    pan.connect(room).connect(hall);
    pan.connect(echo).connect(bus!.echo);
    const made: Strip = { part, gain, filter, pan, room, echo, piano: null };
    strips.set(id, made);
    return made;
  };
  const sound = (seat: Seat, hit: Hit, at: number) => {
    if (!kit || !desk.now) return;
    const { audio } = desk.now;
    const strip = stripOf(seat);
    const volume = VOLUME[hit.sound] * (0.35 + hit.loud * 0.65);
    if (hit.sound === "piano" && keys) {
      strip.piano ??= createPiano({ audio, out: strip.filter }, keys, { most: 14 });
      strip.piano.play(hit.note!, 0.35 + hit.loud * 0.5, at, stepSeconds(BPM) * (hit.long ?? 2));
      return;
    }
    const chord = hit.sound === "stab" || hit.sound === "pad";
    const name = (chord ? `${hit.sound}${hit.note}` : hit.sound === "sub" ? "bass" : hit.sound) as keyof typeof KIT;
    const rate = chord || hit.note === undefined || MADE[hit.sound] === undefined ? 1 : 2 ** ((hit.note - MADE[hit.sound]!) / 12);
    const voice = playClip(audio, kit[name], strip.filter, at, volume, rate);
    if (hit.sound === "bass") voice.source.stop(at + stepSeconds(BPM) * (hit.long ?? 2) * 0.95 + 0.03);
    if (hit.sound === "kick" && bus) {
      // Todo mundo abre espaço para o bumbo, e volta respirando.
      const { gain } = bus.duck;
      gain.cancelScheduledValues(at);
      gain.setTargetAtTime(0.42, at, 0.008);
      gain.setTargetAtTime(1, at + 0.07, 0.085);
    }
  };
  const strike = (seat: Seat, hit: Hit, at: number) => {
    sound(seat, hit, at);
    onHit(seat.id, hit, at);
  };
  const onStep = (step: number, at: number) => {
    const sits = seats.filter(({ live }) => live);
    const done = new Set<number>();
    for (const [a, b] of links) {
      const [one, two] = [sits.find(({ id }) => id === a), sits.find(({ id }) => id === b)];
      if (!one || !two) continue;
      const said = talk(one, two, step);
      for (const [seat, hits] of [[one, said.one], [two, said.two]] as const) for (const hit of hits) strike(seat, hit, at);
      done.add(a).add(b);
    }
    for (const seat of sits) if (!done.has(seat.id)) for (const hit of play(seat.part, styleOf(seat.x), step)) strike(seat, hit, at);
  };
  return {
    get end() {
      return desk.speaker.end;
    },
    get audio() {
      return desk.now?.audio ?? null;
    },
    get links() {
      return links;
    },
    /** Dentro de um clique, toque ou tecla. */
    wake() {
      wake();
      if (!desk.transport) desk.run({ bpm: BPM, swing: SWING, onStep });
    },
    /** Em que passo a música está, ou nada se ainda está muda. */
    get step() {
      return desk.transport && desk.now ? desk.transport.heard : null;
    },
    /** Quem está na mesa agora, e como. Chamado a cada leitura. */
    seat(next: Seat[]) {
      seats = next;
      const sits = next.filter(({ live }) => live);
      links = pairs(sits.length, (a, b) => {
        let least = Infinity;
        for (const [x, y] of sits[a].rim) for (const [u, v] of sits[b].rim) least = Math.min(least, Math.hypot(x - u, y - v));
        return least;
      }, (a, b) => {
        const was = links.some(([one, two]) => (one === sits[a].id && two === sits[b].id) || (one === sits[b].id && two === sits[a].id));
        // Para separar é preciso afastar um pouco mais do que para juntar: na beirada, ninguém pisca.
        return (sits[a].radius + sits[b].radius) * (was ? 0.95 : 0.7);
      }).map(([a, b]) => [sits[a].id, sits[b].id]);
      if (!desk.now) return;
      const now = desk.now.audio.currentTime;
      for (const seat of next) {
        const { gain, filter, pan, room, echo } = stripOf(seat);
        gain.gain.setTargetAtTime(seat.live ? 1 - seat.far * 0.3 : 0, now, seat.live ? 0.03 : 0.09);
        filter.frequency.setTargetAtTime(cutOf(seat.turn), now, 0.05);
        pan.pan.setTargetAtTime(Math.max(-0.75, Math.min(0.75, seat.x * (seat.part === "kick" || seat.part === "bass" ? 0.15 : 0.8))), now, 0.05);
        room.gain.setTargetAtTime(WET[seat.part] * (0.4 + seat.far * 1.5), now, 0.1);
        echo.gain.setTargetAtTime(seat.part === "kick" || seat.part === "bass" ? 0 : WET[seat.part] * seat.far * 0.9, now, 0.1);
      }
      for (const [id, strip] of strips)
        if (!next.some((seat) => seat.id === id)) {
          strip.gain.gain.setTargetAtTime(0, now, 0.05);
          setTimeout(() => strip.gain.disconnect(), 400);
          strips.delete(id);
        }
    },
    /** O toque que apresenta um objeto. */
    tap() {
      const now = desk.now;
      if (now && kit) playClip(now.audio, kit.tap, now.out, now.audio.currentTime, 0.4);
    },
    stop() {
      live = false;
      desk.stop();
      strips.clear();
    },
  };
}
export type Combo = ReturnType<typeof createCombo>;
