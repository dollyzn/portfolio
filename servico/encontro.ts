/**
 * O serviço de encontro: apresenta dois aparelhos um ao outro e, se a conexão direta
 * não abrir, repassa os recados. Não guarda nada em disco e não registra conteúdo,
 * códigos nem endereços. Como instalar: `servico/LEIAME.md`.
 */
import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import { CODE_LENGTH, CODE_LETTERS, GRACE, LARGEST, MEETING_PATH, readAsk, seatsOf, type Ask, type Tell, type Why } from "../src/lab/link/protocol.ts";
import { FIRE_PATH } from "../src/lab/fire/protocol.ts";
import { createFire, type FIRE_LIMITS } from "./fogueira.ts";
import { openStun } from "./stun.ts";

const MINUTE = 60_000;
export const LIMITS = {
  /** Conexões abertas, ao todo e por endereço. */
  sockets: 300,
  socketsEach: 12,
  rooms: 120,
  /** Salas abertas por endereço em uma hora. */
  roomsEach: 40,
  /** Códigos errados em dez minutos, por endereço e ao todo. */
  tries: 8,
  triesAll: 400,
  /** Recados por segundo, com uma folga para rajadas. */
  rate: 90,
  burst: 240,
  /** Caracteres por segundo, também com folga. */
  flow: 60_000,
  flood: 240_000,
  code: 5 * MINUTE,
  /** Sala com um só. */
  alone: 10 * MINUTE,
  /** Sala com mais gente. */
  life: 120 * MINUTE,
  grace: GRACE,
  /** Quem conecta e não diz nada sai. */
  silence: 10_000,
  /** O que um aparelho lento pode acumular sem ler. */
  backlog: 512_000,
};
type Limits = typeof LIMITS;

type Seat = { token: string; life: string; socket: WebSocket | null; joined: number; leaves?: NodeJS.Timeout };
type Room = { id: string; toy: string; seats: Seat[]; code: string | null; codeUntil: number; born: number; aloneSince: number; pair: string | null; renews?: NodeJS.Timeout };
type Guest = { who: string; room: Room | null; seat: Seat | null; tokens: number; flow: number; at: number; alive: boolean };

export type MeetingOptions = { port?: number; origins: string[]; stun?: string | null; /** O endereço de verdade vem do nginx. Só ligar atrás dele. */ proxied?: boolean; limits?: Partial<Limits>; /** A Fogueira, com limites só dela. `false` desliga só ela. */ fire?: Partial<typeof FIRE_LIMITS> | false };

/** Conta acontecimentos por chave dentro de uma janela de tempo. */
function createCounter(window: number) {
  const marks = new Map<string, number[]>();
  const fresh = (key: string, now: number) => (marks.get(key) ?? []).filter((at) => now - at < window);
  return {
    count: (key: string, now: number) => fresh(key, now).length,
    add: (key: string, now: number) => void marks.set(key, [...fresh(key, now), now]),
    sweep(now: number) {
      for (const key of marks.keys()) if (!fresh(key, now).length) marks.delete(key);
    },
  };
}

export async function startMeeting({ port = 3004, origins, stun = null, proxied = false, limits, fire: fireside = {} }: MeetingOptions) {
  const most = { ...LIMITS, ...limits };
  const rooms = new Map<string, Room>();
  const codes = new Map<string, Room>();
  const guests = new Map<WebSocket, Guest>();
  const opened = createCounter(60 * MINUTE);
  const missed = createCounter(10 * MINUTE);
  // O endereço nunca fica guardado: só um resumo dele, com uma chave que morre com o processo.
  const key = randomBytes(32);
  const whoIs = (request: IncomingMessage) => {
    const told = proxied ? request.headers["x-real-ip"] : undefined;
    return createHmac("sha256", key).update(String(told ?? request.socket.remoteAddress)).digest("base64url");
  };
  const fire = fireside ? createFire(fireside) : null;
  let stopped = false;
  const secret = () => randomBytes(16).toString("base64url");
  /** Um segredo de mão única a partir de outro: o mesmo de antes de reiniciar, sem ter guardado nada. */
  const derive = (what: string, from: string) => createHash("sha256").update(`${what}:${from}`).digest().subarray(0, 16).toString("base64url");
  /** Muda a cada partida. Quem volta com outra marca estava aqui antes de reiniciar. */
  const run = secret();

  const server = createServer((request, response) => {
    const well = request.method === "GET" && request.url === `${MEETING_PATH}/saude`;
    response.writeHead(well ? 200 : 404, { "Content-Type": "text/plain", "Cache-Control": "no-store" }).end(well ? "ok" : "");
  });
  const sockets = new WebSocketServer({ noServer: true, maxPayload: LARGEST + 500, perMessageDeflate: false, clientTracking: false });

  const tell = (socket: WebSocket | null | undefined, said: Tell) => {
    if (socket?.readyState !== 1) return;
    // Quem não lê não pode encher a memória dos outros.
    if (socket.bufferedAmount > most.backlog) return socket.terminate();
    socket.send(JSON.stringify(said));
  };
  const other = (room: Room, seat: Seat) => room.seats.find((one) => one !== seat);
  /** Uma roda: a sala de quem aceita mais de dois. */
  const many = (room: Room) => seatsOf(room.toy) > 2;
  const full = (room: Room) => room.seats.length >= seatsOf(room.toy);
  const firstOf = (room: Room) => room.seats.reduce((old, one) => (one.joined < old.joined ? one : old));
  const introduce = (room: Room) => {
    if (many(room)) {
      const mates = room.seats.toSorted((a, b) => a.joined - b.joined).map(({ life, socket }) => ({ life, here: !!socket }));
      for (const { socket, life } of room.seats) tell(socket, { is: "crowd", me: life, mates, ...(room.pair ? { pair: room.pair } : {}), ...(room.renews ? { part: true } : {}) });
      return;
    }
    for (const seat of room.seats) {
      const peer = other(room, seat);
      if (peer) tell(seat.socket, { is: "peer", here: !!peer.socket, life: peer.life, first: firstOf(room) === seat, ...(room.pair ? { pair: room.pair } : {}) });
    }
  };
  const dropCode = (room: Room) => {
    if (room.code) codes.delete(room.code);
    room.code = null;
  };
  const giveCode = (room: Room, seat: Seat) => {
    // Em uma roda, todos mostram o mesmo código, e ele só troca perto de vencer.
    const left = room.codeUntil - Date.now();
    if (many(room) && room.code && left > Math.min(20_000, most.code / 4)) return tell(seat.socket, { is: "code", code: room.code, lasts: left });
    dropCode(room);
    let code: string;
    do code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
    while (codes.has(code));
    room.code = code;
    room.codeUntil = Date.now() + most.code;
    codes.set(code, room);
    for (const { socket } of many(room) ? room.seats : [seat]) tell(socket, { is: "code", code, lasts: most.code });
  };
  const close = (room: Room) => {
    dropCode(room);
    clearTimeout(room.renews);
    rooms.delete(room.id);
    for (const seat of room.seats) {
      clearTimeout(seat.leaves);
      const guest = seat.socket && guests.get(seat.socket);
      if (guest) Object.assign(guest, { room: null, seat: null });
      tell(seat.socket, { is: "no", why: "lost" });
    }
  };
  const vacate = (room: Room, seat: Seat) => {
    clearTimeout(seat.leaves);
    room.seats = room.seats.filter((one) => one !== seat);
    if (!room.seats.length) return close(room);
    room.aloneSince = Date.now();
    if (many(room)) {
      // Quem saiu não volta com o segredo antigo.
      room.pair = secret();
      return introduce(room);
    }
    tell(room.seats[0].socket, { is: "gone" });
  };
  const greet = (socket: WebSocket, room: Room, seat: Seat) => tell(socket, { is: "room", room: room.id, seat: seat.token, first: firstOf(room) === seat, stun, run });
  const sit = (socket: WebSocket, guest: Guest, room: Room, token = secret(), joined = performance.now()) => {
    const seat: Seat = { token, life: derive("quem", token), socket, joined };
    room.seats.push(seat);
    Object.assign(guest, { room, seat });
    greet(socket, room, seat);
    return seat;
  };
  const make = (toy: string, now: number, id = secret()) => {
    const room: Room = { id, toy, seats: [], code: null, codeUntil: 0, born: now, aloneSince: now, pair: null };
    rooms.set(id, room);
    return room;
  };
  /**
   * O serviço reiniciou e um dos dois voltou. A sala renasce com um nome tirado do segredo
   * da dupla: só os dois chegam nela, e o convite antigo não abre mais nada.
   */
  const renew = (socket: WebSocket, guest: Guest, { seat: token, renew: again }: Extract<Ask, { do: "back" }>, now: number): Why | null => {
    if (!again || again.run === run) return "lost";
    const id = derive("sala", again.pair);
    let room = rooms.get(id);
    if (room && (room.toy !== again.toy || full(room))) return "lost";
    if (!room) {
      if (rooms.size >= most.rooms || opened.count(guest.who, now) >= most.roomsEach) return "busy";
      opened.add(guest.who, now);
      const made = (room = make(again.toy, now, id));
      made.pair = again.pair;
      // O outro tem o prazo de sempre para voltar também.
      made.renews = setTimeout(() => {
        made.renews = undefined;
        // Da roda, quem não voltou até aqui saiu.
        if (many(made)) introduce(made);
        else tell(made.seats[0]?.socket, { is: "gone" });
      }, most.grace);
    } else if (!many(room)) {
      clearTimeout(room.renews);
      room.renews = undefined;
    }
    sit(socket, guest, room, token, again.place ?? (again.first ? 0 : performance.now()));
    introduce(room);
    return null;
  };

  const hear = (socket: WebSocket, guest: Guest, ask: Ask) => {
    const now = Date.now();
    const no = (why: Why) => tell(socket, { is: "no", why });
    const { room, seat } = guest;
    switch (ask.do) {
      case "open": {
        if (room) return;
        if (rooms.size >= most.rooms || opened.count(guest.who, now) >= most.roomsEach) return no("busy");
        opened.add(guest.who, now);
        const made = make(ask.toy, now);
        giveCode(made, sit(socket, guest, made));
        return many(made) ? introduce(made) : undefined;
      }
      case "join": {
        if (room) return;
        if (missed.count(guest.who, now) >= most.tries || missed.count("todos", now) >= most.triesAll) return no("tries");
        const wanted = "code" in ask ? codes.get(ask.code) : rooms.get(ask.room);
        if (!wanted || ("code" in ask && wanted.codeUntil < now)) {
          missed.add(guest.who, now);
          missed.add("todos", now);
          return no("lost");
        }
        if (wanted.toy !== ask.toy) return no("toy");
        if (full(wanted)) return no("full");
        sit(socket, guest, wanted);
        if (!many(wanted)) {
          clearTimeout(wanted.renews);
          wanted.renews = undefined;
        }
        // Dupla nova, segredo novo: quem já saiu não volta com o antigo.
        wanted.pair = secret();
        // O código vale uma entrada só. Em uma roda, vale enquanto couber gente.
        if (!many(wanted) || full(wanted)) dropCode(wanted);
        return introduce(wanted);
      }
      case "back": {
        // Quem caiu antes de saber o nome novo da sala ainda volta com o antigo.
        const old = rooms.get(ask.room) ?? (ask.renew && ask.renew.run !== run ? rooms.get(derive("sala", ask.renew.pair)) : undefined);
        const mine = old?.seats.find(({ token }) => token === ask.seat);
        if (room) return no("lost");
        if (!old || !mine) {
          const why = renew(socket, guest, ask, now);
          return why ? no(why) : undefined;
        }
        // A conexão antiga pode nem saber que caiu.
        if (mine.socket) {
          const before = guests.get(mine.socket);
          if (before) Object.assign(before, { room: null, seat: null });
          mine.socket.terminate();
        }
        clearTimeout(mine.leaves);
        mine.socket = socket;
        Object.assign(guest, { room: old, seat: mine });
        greet(socket, old, mine);
        if (old.seats.length < 2 && !many(old)) return old.renews ? undefined : tell(socket, { is: "gone" });
        return introduce(old);
      }
      case "code":
        if (room && seat && !full(room)) giveCode(room, seat);
        return;
      case "leave":
        if (room && seat) vacate(room, seat);
        Object.assign(guest, { room: null, seat: null });
        return;
      case "ping":
        return tell(socket, { is: "pong" });
      case "sign":
      case "pass":
        if (!room || !seat) return;
        if (!many(room)) return tell(other(room, seat)?.socket, { is: ask.do, data: ask.data });
        // Em uma roda, cada recado tem um destino, e chega dizendo de quem é.
        return tell(room.seats.find((one) => one !== seat && one.life === ask.to)?.socket, { is: ask.do, data: ask.data, from: seat.life });
    }
  };

  const welcome = (socket: WebSocket, who: string) => {
    const guest: Guest = { who, room: null, seat: null, tokens: most.burst, flow: most.flood, at: Date.now(), alive: true };
    guests.set(socket, guest);
    const silent = setTimeout(() => !guest.room && socket.terminate(), most.silence);
    socket.on("message", (data, binary) => {
      const now = Date.now();
      const passed = (now - guest.at) / 1000;
      const size = (data as Buffer).length;
      guest.at = now;
      guest.tokens = Math.min(most.burst, guest.tokens + passed * most.rate) - 1;
      guest.flow = Math.min(most.flood, guest.flow + passed * most.flow) - size;
      if (binary || guest.tokens < 0 || guest.flow < 0) return socket.close(1008);
      const ask = readAsk(String(data));
      if (!ask) return socket.close(1008);
      hear(socket, guest, ask);
    });
    socket.on("pong", () => (guest.alive = true));
    socket.on("error", () => {});
    socket.on("close", () => {
      clearTimeout(silent);
      guests.delete(socket);
      const { room, seat } = guest;
      if (!room || !seat) return;
      seat.socket = null;
      if (stopped) return;
      seat.leaves = setTimeout(() => vacate(room, seat), most.grace);
      introduce(room);
    });
  };

  server.on("upgrade", (request, socket, head) => {
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.on("error", () => {});
    const warm = request.url === FIRE_PATH;
    if (request.url !== MEETING_PATH && !warm) return refuse("404 Not Found");
    if (!origins.includes(request.headers.origin ?? "")) return refuse("403 Forbidden");
    const who = whoIs(request);
    if (warm) return fire?.allows(who) ? fire.open(request, socket, head, who) : refuse("503 Service Unavailable");
    let same = 0;
    for (const guest of guests.values()) if (guest.who === who) same++;
    if (guests.size >= most.sockets || same >= most.socketsEach) return refuse("503 Service Unavailable");
    sockets.handleUpgrade(request, socket, head, (open) => welcome(open, who));
  });
  // Cabeçalhos pela metade não seguram conexão.
  server.headersTimeout = server.requestTimeout = 10_000;

  const beat = setInterval(() => {
    for (const [socket, guest] of guests) {
      if (!guest.alive) socket.terminate();
      guest.alive = false;
      if (socket.readyState === 1) socket.ping();
    }
  }, 15_000);
  const sweep = setInterval(() => {
    const now = Date.now();
    opened.sweep(now);
    missed.sweep(now);
    for (const room of rooms.values()) if (now - room.born > most.life || (room.seats.length < 2 && now - room.aloneSince > most.alone)) close(room);
  }, Math.min(5000, most.alone));

  await new Promise<void>((done, failed) => server.once("error", failed).listen(port, done));
  return {
    port: (server.address() as AddressInfo).port,
    get fire() {
      return fire;
    },
    get rooms() {
      return rooms.size;
    },
    async stop() {
      stopped = true;
      clearInterval(beat);
      clearInterval(sweep);
      for (const room of rooms.values()) {
        clearTimeout(room.renews);
        for (const seat of room.seats) clearTimeout(seat.leaves);
      }
      for (const socket of guests.keys()) socket.terminate();
      fire?.stop();
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    },
  };
}

if (import.meta.main) {
  const { PORT, ORIGENS = "", STUN_PORTA = "3478", STUN_URL, ATRAS_DO_NGINX, LIMITE_POR_ENDERECO, FOGUEIRA } = process.env;
  const told = ORIGENS.split(",").map((origin) => origin.trim()).filter(Boolean);
  // A palavra na lista de endereços desliga só a Fogueira sem mexer em mais nada: o `.env` da VPS já chega até aqui.
  const cold = FOGUEIRA === "0" || told.includes("sem-fogueira");
  const origins = told.filter((origin) => origin !== "sem-fogueira");
  if (!origins.length) throw new Error("Falta ORIGENS: os endereços do site que podem usar o serviço.");
  const each = Number(LIMITE_POR_ENDERECO) || undefined;
  const meeting = await startMeeting({ port: Number(PORT) || undefined, origins, stun: STUN_URL || null, proxied: ATRAS_DO_NGINX === "1", limits: each ? { socketsEach: each, roomsEach: each * 4 } : undefined, fire: cold ? false : each ? { socketsEach: each, doors: each * 8 } : {} });
  const stun = Number(STUN_PORTA) ? await openStun(Number(STUN_PORTA)) : null;
  console.info(`Encontro na porta ${meeting.port}${stun ? `, STUN na ${STUN_PORTA}/udp` : ", sem STUN"}${cold ? ", sem fogueira" : ""}.`);
  const leave = async () => {
    stun?.close();
    await meeting.stop();
    process.exit(0);
  };
  process.once("SIGTERM", leave);
  process.once("SIGINT", leave);
}
