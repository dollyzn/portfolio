/**
 * A Fogueira: uma roda para quem está no Lab agora. Mora ao lado do serviço de encontro, com porta
 * de entrada, contas e limites próprios: se ela encher, as salas dos outros experimentos nem notam.
 * Tudo vive só na memória. Ninguém vê o endereço de ninguém, porque nenhum aparelho fala com outro.
 */
import { randomInt } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { coolOf, LARGEST_GESTURE, LOG_HEAT, PAUSE, readGesture, RING, type Kind, type News, type Spark } from "../src/lab/fire/protocol.ts";

export const FIRE_LIMITS = {
  /** Gente ao todo e por endereço. */
  sockets: 200,
  socketsEach: 5,
  /** Chegadas por endereço em dez minutos. */
  doors: 40,
  /** Recados por segundo, com folga para rajadas. Passou disso, sai. */
  rate: 16,
  burst: 48,
  /** De quanto em quanto tempo as novidades saem, todas juntas. */
  beat: 150,
  /** De quanto em quanto tempo uma roda sabe que mudou a conta das outras. */
  tally: 2000,
  /** Sem nenhum gesto por este tempo, a faísca vai dormir. */
  idle: 15 * 60_000,
  /** O que um aparelho lento pode acumular sem ler. */
  backlog: 64_000,
};
type Limits = typeof FIRE_LIMITS;
type Guest = { socket: WebSocket; who: string; spark: Spark; ring: Ring; tokens: number; at: number; acted: number; alive: boolean; last: Partial<Record<Kind | "move", number>> };
type Ring = { guests: Set<Guest>; heat: number; heatAt: number; moved: Set<Guest>; done: Extract<News, { is: "beat" }>["done"]; warmed: boolean; told: number; toldAt: number };

export function createFire(limits: Partial<Limits> = {}) {
  const most = { ...FIRE_LIMITS, ...limits };
  const sockets = new WebSocketServer({ noServer: true, maxPayload: LARGEST_GESTURE * 2, perMessageDeflate: false, clientTracking: false });
  const rings = new Set<Ring>();
  const guests = new Set<Guest>();
  const doors = new Map<string, number[]>();

  const tell = ({ socket }: Guest, text: string) => {
    if (socket.readyState !== 1) return;
    if (socket.bufferedAmount > most.backlog) return socket.terminate();
    socket.send(text);
  };
  const toAll = (ring: Ring, news: News, except?: Guest) => {
    const text = JSON.stringify(news);
    for (const guest of ring.guests) if (guest !== except) tell(guest, text);
  };
  const heatOf = (ring: Ring) => coolOf(ring.heat, (Date.now() - ring.heatAt) / 1000);
  const round = (value: number) => Math.round(value * 1000) / 1000;
  const whole = (guest: Guest) => tell(guest, JSON.stringify({ is: "ring", me: guest.spark.id, sparks: [...guest.ring.guests].map(({ spark }) => spark), heat: round(heatOf(guest.ring)), all: guests.size } satisfies News));
  /** A roda mais cheia que ainda tem lugar: melhor uma fogueira com gente do que duas vazias. */
  const ringFor = () => {
    const open = [...rings].filter((ring) => ring.guests.size < RING).toSorted((a, b) => b.guests.size - a.guests.size)[0];
    if (open) return open;
    const ring: Ring = { guests: new Set(), heat: 0.7, heatAt: Date.now(), moved: new Set(), done: [], warmed: false, told: 0, toldAt: 0 };
    rings.add(ring);
    return ring;
  };
  /** O maior vão entre as faíscas que já estão na roda. */
  const gapIn = (ring: Ring) => {
    const turns = [...ring.guests].map(({ spark }) => spark.turn).toSorted((a, b) => a - b);
    if (!turns.length) return 90;
    let [best, wide] = [0, -1];
    turns.forEach((turn, at) => {
      const gap = (turns[(at + 1) % turns.length] - turn + 360) % 360 || 360;
      if (gap > wide) [best, wide] = [turn + gap / 2, gap];
    });
    return Math.round(best) % 360;
  };
  const leave = (guest: Guest) => {
    if (!guests.delete(guest)) return;
    const { ring } = guest;
    ring.guests.delete(guest);
    ring.moved.delete(guest);
    ring.done = ring.done.filter(({ id }) => id !== guest.spark.id);
    if (!ring.guests.size) return void rings.delete(ring);
    toAll(ring, { is: "gone", id: guest.spark.id, all: guests.size });
    ring.told = guests.size;
  };
  const hear = (guest: Guest, raw: string) => {
    const now = Date.now();
    guest.tokens = Math.min(most.burst, guest.tokens + ((now - guest.at) / 1000) * most.rate) - 1;
    guest.at = now;
    const gesture = readGesture(raw);
    if (!gesture || guest.tokens < 0) return guest.socket.close(1008);
    // Cedo demais não é motivo para sair: o gesto só não conta.
    const pause = PAUSE[gesture.do] * 0.7;
    if (now - (guest.last[gesture.do] ?? 0) < pause) return;
    guest.last[gesture.do] = guest.acted = now;
    const { ring, spark } = guest;
    if (gesture.do === "move") {
      Object.assign(spark, { turn: gesture.turn, far: gesture.far });
      return void ring.moved.add(guest);
    }
    ring.done.push({ id: spark.id, kind: gesture.do, note: gesture.note ?? 0 });
    if (gesture.do !== "log" && gesture.do !== "blow") return;
    [ring.heat, ring.heatAt] = [Math.min(1, heatOf(ring) + (gesture.do === "log" ? LOG_HEAT : 0.05)), now];
    ring.warmed = true;
  };
  /** Um número sorteado, com final que ninguém mais tem na roda: é dele que sai a cor, e não diz mais nada. */
  const numberIn = (ring: Ring) => {
    const taken = new Set([...ring.guests].map(({ spark }) => spark.id % RING));
    let id = 0;
    do id = randomInt(1, 2 ** 31 - 1);
    while (taken.has(id % RING));
    return id;
  };
  const welcome = (socket: WebSocket, who: string) => {
    const ring = ringFor();
    const now = Date.now();
    const guest: Guest = { socket, who, ring, spark: { id: numberIn(ring), turn: gapIn(ring), far: 62 }, tokens: most.burst, at: now, acted: now, alive: true, last: {} };
    guests.add(guest);
    ring.guests.add(guest);
    whole(guest);
    toAll(ring, { is: "come", spark: guest.spark, all: guests.size }, guest);
    ring.told = guests.size;
    socket.on("message", (data, binary) => (binary ? socket.close(1008) : hear(guest, String(data))));
    socket.on("pong", () => (guest.alive = true));
    socket.on("error", () => {});
    socket.on("close", () => leave(guest));
  };

  const beat = setInterval(() => {
    const now = Date.now();
    for (const ring of rings) {
      const stale = ring.told !== guests.size && now - ring.toldAt > most.tally;
      if (!ring.moved.size && !ring.done.length && !stale) continue;
      if (stale) [ring.told, ring.toldAt] = [guests.size, now];
      const text = JSON.stringify({ is: "beat", moved: [...ring.moved].map(({ spark }) => spark), done: ring.done.slice(-200), ...(ring.warmed ? { heat: round(heatOf(ring)) } : {}), ...(stale ? { all: guests.size } : {}) } satisfies News);
      ring.moved.clear();
      [ring.done, ring.warmed] = [[], false];
      for (const guest of ring.guests) tell(guest, text);
    }
  }, most.beat);
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [who, marks] of doors) {
      const fresh = marks.filter((at) => now - at < 600_000);
      if (fresh.length) doors.set(who, fresh);
      else doors.delete(who);
    }
    for (const guest of guests) {
      if (!guest.alive) {
        guest.socket.terminate();
        continue;
      }
      guest.alive = false;
      if (guest.socket.readyState === 1) guest.socket.ping();
      if (now - guest.acted < most.idle) continue;
      tell(guest, JSON.stringify({ is: "no", why: "idle" } satisfies News));
      guest.socket.close(1000);
    }
    // Duas rodas que cabem em uma se juntam: ninguém fica sozinho com gente na fogueira ao lado.
    const [small, next] = [...rings].toSorted((a, b) => a.guests.size - b.guests.size);
    if (!small || !next || small.guests.size + next.guests.size > RING - 1) return;
    for (const guest of small.guests) {
      guest.ring = next;
      guest.spark.turn = gapIn(next);
      next.guests.add(guest);
    }
    next.heat = Math.max(heatOf(next), heatOf(small));
    next.heatAt = now;
    rings.delete(small);
    for (const guest of next.guests) whole(guest);
  }, 15_000);

  return {
    /** Diz se este endereço pode entrar agora. */
    allows(who: string) {
      const now = Date.now();
      let same = 0;
      for (const guest of guests) if (guest.who === who) same++;
      const marks = (doors.get(who) ?? []).filter((at) => now - at < 600_000);
      if (guests.size >= most.sockets || same >= most.socketsEach || marks.length >= most.doors) return false;
      doors.set(who, [...marks, now]);
      return true;
    },
    open: (request: IncomingMessage, socket: Duplex, head: Buffer, who: string) => sockets.handleUpgrade(request, socket, head, (made) => welcome(made, who)),
    get size() {
      return guests.size;
    },
    get rings() {
      return [...rings].map((ring) => ring.guests.size);
    },
    stop() {
      clearInterval(beat);
      clearInterval(sweep);
      for (const { socket } of guests) socket.terminate();
    },
  };
}
export type Fire = ReturnType<typeof createFire>;
