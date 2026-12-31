import { createBank } from "../audio/bank";
import { playClip } from "../audio/clips";
import { bass, clap, crash, hat, kick, pad, riser, shaker } from "../audio/club";
import type { Desk } from "../audio/desk";
import { createPiano, type Piano } from "../audio/piano";
import { BAR, stepSeconds } from "../audio/transport";
import { DROP, sceneAt, TURN, type House } from "./song";

const KIT = {
  kick: kick(),
  clap: clap(),
  hat: hat(),
  open: hat({ long: 0.15, low: 6900 }),
  shaker: shaker(),
  bass: bass(36),
  pad: pad([60], { seconds: 5, cut: 1400 }),
  riser: riser({ seconds: 4 }),
  crash: crash(),
};
type Sound = keyof typeof KIT;
/** O pulso do prato fechado: os fortes e os quase mudos. */
const TICKS = [0.5, 0.2, 0.1, 0.32, 0.42, 0.18, 0.1, 0.36, 0.5, 0.2, 0.12, 0.3, 0.42, 0.24, 0.1, 0.4];
/** Por onde o som passa: atrás da parede só chega o grave. */
const WALL = { shut: 150, open: 17000 };

const throughWall = (open: number) => 0.1 + 0.9 * open ** 1.35;
/** A frase é a protagonista: ela fica por cima da banda. */
const LEAD = 1.7;

/** O que a cena desenha: uma nota da frase, com a hora em que ela se ouve. */
export type Shine = { at: number; until: number; note: number; force: number };

export function createHouse(desk: Desk, strings: Map<string, AudioBuffer>) {
  let gone = false;
  let kit: Record<Sound, AudioBuffer> | null = null;
  const ready = createBank(KIT, { live: () => !gone }).then((bank) => void (kit = bank));
  let hand: Piano | null = null;
  let board: ReturnType<typeof wire> | null = null;
  let chords: AudioBuffer[] = [];
  let song: House | null = null;
  let tapping: GainNode[] = [];
  let shines: Shine[] = [];
  const kicks: number[] = [];

  function wire() {
    const { audio, out, room } = desk.wake();
    const gain = (value: number, ...to: AudioNode[]) => {
      const node = audio.createGain();
      node.gain.value = value;
      to.forEach((one) => node.connect(one));
      return node;
    };
    const wall = audio.createBiquadFilter();
    wall.type = "lowpass";
    wall.frequency.value = WALL.shut;
    wall.Q.value = 0.5;
    wall.frequency.automationRate = "k-rate";
    // A parede também abaixa o volume, não só o brilho.
    const door = gain(0.1, out);
    wall.connect(door);
    door.connect(gain(0.1, room));
    const drums = gain(1, wall);
    const pump = gain(1, wall);
    // O eco da frase: três semicolcheias depois, cada vez mais escuro.
    const echo = audio.createDelay(1);
    const back = gain(0.38, echo);
    const dark = audio.createBiquadFilter();
    dark.type = "lowpass";
    dark.frequency.value = 2400;
    const send = gain(0, echo);
    echo.connect(dark).connect(back);
    dark.connect(gain(0.8, out));
    const lead = gain(LEAD, out);
    lead.connect(send);
    lead.connect(gain(0.35, room));
    return { audio, wall, door, drums, pump, echo, send, lead, player: createPiano({ audio, out: lead }, strings, { most: 18 }), out, room };
  }
  const wake = () => {
    if (hand) return desk.wake();
    const { audio, out, room } = desk.wake();
    const near = audio.createGain();
    near.gain.value = LEAD;
    near.connect(out);
    hand = createPiano({ audio, out: near }, strings);
    const send = audio.createGain();
    send.gain.value = 0.5;
    hand.out.connect(send).connect(room);
    return desk.wake();
  };
  /** Cada acorde vira uma amostra só: no compasso ele custa uma voz, não quatro. */
  const press = async ({ chords: all }: House) => {
    const long = 1.5;
    const audio = new OfflineAudioContext(1, Math.ceil(all.length * long * 32000), 32000);
    const piano = createPiano({ audio: audio as unknown as AudioContext, out: audio.destination }, strings, { most: 99 });
    all.forEach(({ notes }, at) => notes.forEach((note, which) => piano.play(note, 0.72 + (which === notes.length - 1 ? 0.1 : 0), at * long + 0.01, 1.1)));
    const sheet = (await audio.startRendering()).getChannelData(0);
    return all.map((_, at) => {
      const data = sheet.slice(Math.round(at * long * 32000), Math.round((at + 1) * long * 32000));
      const buffer = new AudioBuffer({ length: data.length, sampleRate: 32000 });
      buffer.copyToChannel(data, 0);
      return buffer;
    });
  };
  const hit = (name: Sound, to: AudioNode, at: number, volume: number, rate = 1) => (kit && board ? playClip(board.audio, kit[name], to, at, volume, rate) : null);

  const lay = (at: number, index: number, level: number, seconds: number) => {
    if (!song || !board || !kit) return;
    const { audio, pump } = board;
    for (const old of tapping) old.gain.setTargetAtTime(0, at, 0.12);
    tapping = [];
    if (level <= 0) return;
    for (const note of song.chords[index].notes) {
      const source = audio.createBufferSource();
      source.buffer = kit.pad;
      source.loop = true;
      source.playbackRate.value = 2 ** ((note - 60) / 12);
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.setTargetAtTime(level * 0.17, at, 0.16);
      source.connect(gain).connect(pump);
      source.onended = () => gain.disconnect();
      source.start(at, (note * 0.37) % 4);
      source.stop(at + seconds + 0.7);
      tapping.push(gain);
    }
  };

  const onStep = (step: number, at: number) => {
    if (!song || !board) return;
    const bar = Math.floor(step / BAR);
    const spot = step % BAR;
    const now = sceneAt(bar);
    const pace = stepSeconds(song.bpm);
    const { wall, door, drums, pump, player, send, audio } = board;
    const index = bar % 4;
    const last = bar === DROP - 1 || (bar >= DROP && (bar - DROP) % TURN === TURN - 1);
    // O instante de silêncio antes da virada vale mais que qualquer subida.
    const hush = last && spot >= 14;
    if (spot === 0) {
      const next = sceneAt(bar + 1);
      const tuneOf = (open: number) => WALL.shut * (WALL.open / WALL.shut) ** open;
      wall.frequency.setTargetAtTime(tuneOf((now.open + next.open) / 2), at, pace * 6);
      door.gain.setTargetAtTime(throughWall((now.open + next.open) / 2), at, pace * 5);
      send.gain.setTargetAtTime(bar < 2 ? 0 : 0.18 + now.rise * 0.3, at, 0.3);
      lay(at, index, now.pad, pace * BAR);
      if (now.rise && !sceneAt(bar - 1).rise) {
        const bars = bar < DROP ? DROP - bar : TURN - ((bar - DROP) % TURN);
        hit("riser", board.lead, at, 0.34, 4 / (bars * BAR * pace));
      }
      if (now.kick && !sceneAt(bar - 1).kick && bar >= DROP) hit("crash", drums, at, 0.42);
    }
    for (const { step: from, note, long, force } of song.line) {
      if (from !== step % (song.bars * BAR) || hush) continue;
      player.play(note, Math.min(1, 0.42 + force * 0.5), at, long * pace);
      if (now.high) player.play(note + 12, 0.34 + force * 0.3, at, long * pace);
      shines.push({ at, until: at + long * pace, note, force: 0.5 + force * 0.5 });
    }
    if (hush) return;
    if (now.kick && spot % 4 === 0) {
      hit("kick", drums, at, 0.8);
      kicks.push(at);
      pump.gain.setValueAtTime(0.3, at);
      pump.gain.linearRampToValueAtTime(1, at + pace * 3.2);
    }
    if (now.hat) {
      const lilt = 0.9 + Math.random() * 0.2;
      hit("hat", drums, at, TICKS[spot] * 0.34 * now.hat * lilt);
      if (spot % 4 === 2) hit("open", drums, at, 0.26 * now.hat);
      if (now.hat === 1 && spot % 2) hit("shaker", drums, at, 0.12 * lilt);
    }
    if (now.clap && (spot === 4 || spot === 12)) hit("clap", drums, at, 0.5);
    // A subida: as palmas dobram, e dobram de novo.
    if (now.rise > 0.45 && spot % (last ? (spot >= 8 ? 1 : 2) : 4) === 0) hit("clap", drums, at, 0.12 + now.rise * 0.24 + (spot / BAR) * 0.1, 1 + now.rise * 0.12);
    const { root } = song.chords[index];
    if (now.bass)
      for (const [from, up, long] of song.bass) {
        if (from !== spot) continue;
        const note = 28 + ((root - 28 + 120) % 12) + up;
        const played = hit("bass", pump, at, 0.5, 2 ** ((note - 36) / 12));
        played?.gain.gain.setTargetAtTime(0, at + long * pace, 0.03);
      }
    if (now.comp)
      for (const [from, long, force] of song.comp) {
        if (from !== spot || !chords[index]) continue;
        const played = playClip(audio, chords[index], pump, at, force * now.comp * 0.62);
        played.gain.gain.setTargetAtTime(0, at + long * pace, 0.05);
      }
  };

  return {
    ready,
    /** Chamar dentro de um toque ou tecla. */
    wake,
    strike(note: number, force: number) {
      wake();
      hand!.strike(note, force);
    },
    release: (note: number) => hand?.release(note),
    pedal: (down: boolean) => hand?.pedal(down),
    get song() {
      return song;
    },
    /** A frase começa a girar sozinha, e a pista chega atrás dela. */
    async begin(next: House) {
      wake();
      const [, made] = await Promise.all([ready, press(next)]);
      if (gone) return false;
      board ??= wire();
      board.wall.frequency.cancelScheduledValues(0);
      board.wall.frequency.value = WALL.shut;
      board.echo.delayTime.value = stepSeconds(next.bpm) * 3;
      board.lead.gain.cancelScheduledValues(0);
      board.lead.gain.value = LEAD;
      board.door.gain.cancelScheduledValues(0);
      board.door.gain.value = throughWall(0);
      board.pump.gain.cancelScheduledValues(0);
      board.pump.gain.value = 1;
      board.drums.gain.cancelScheduledValues(0);
      board.drums.gain.value = 1;
      [song, chords, shines] = [next, made, []];
      desk.run({ bpm: next.bpm, swing: 0.14, onStep });
      return true;
    },
    /** Volta para a sala: a pista some, o piano fica. */
    home() {
      desk.rest();
      song = null;
      shines = [];
      if (!board) return;
      const now = board.audio.currentTime;
      for (const bus of [board.drums, board.pump, board.lead]) {
        bus.gain.cancelScheduledValues(now);
        bus.gain.setTargetAtTime(0, now, 0.25);
      }
      for (const old of tapping) old.gain.setTargetAtTime(0, now, 0.2);
      tapping = [];
      board.player.hush(0.8);
    },
    /** Em que compasso a música está, com fração, ou menos um na sala. */
    get bar() {
      return song && desk.transport ? Math.max(0, desk.transport.heard / BAR) : -1;
    },
    /** As notas da frase que se ouvem agora e quanto tempo faz do último bumbo. */
    look() {
      const audio = desk.now?.audio;
      if (!audio) return { shining: [] as Shine[], beat: 9 };
      const heard = audio.currentTime - (audio.outputLatency || audio.baseLatency || 0);
      shines = shines.filter(({ until }) => until > heard - 0.1);
      while (kicks.length > 1 && kicks[1] <= heard) kicks.shift();
      return { shining: shines.filter(({ at, until }) => at <= heard && until > heard), beat: song && kicks[0] <= heard ? heard - kicks[0] : 9 };
    },
    stop() {
      gone = true;
    },
  };
}
export type HouseBand = ReturnType<typeof createHouse>;
