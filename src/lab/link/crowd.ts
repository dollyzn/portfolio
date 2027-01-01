import { createDirect } from "./direct.ts";
import { meetingUrl, type Rough } from "./link.ts";
import { createPost } from "./post.ts";
import { GRACE, LARGEST_BODY, readPacket, readTell, seatsOf, type Ask, type Mate, type Packet, type Path, type Tell, type Want, type Why } from "./protocol.ts";
import { createShared } from "./shared.ts";

/**
 * Uma roda de aparelhos, com entrada e saída a qualquer momento. Cada par tenta a sua
 * conexão direta e, enquanto ela não abre, passa pelo serviço. Um vizinho que cai não
 * atrapalha os outros: cada linha vive e morre sozinha.
 */
export type CrowdState =
  | "off"
  /** Falando com o serviço. */
  | "opening"
  /** Dentro da roda, com ou sem mais gente. */
  | "in"
  /** A roda acabou ou não abriu. */
  | "over";
export type Neighbour = { life: string; /** O caminho de agora. Vazio se caiu e está voltando. */ path: Path | null };
export type CrowdView = { state: CrowdState; why: Why | "offline" | null; room: string | null; code: string | null; me: string | null; /** Do mais antigo ao mais novo, sem mim. */ mates: Neighbour[]; /** O meu lugar na fila de chegada. */ seat: number };

const TICK = 250;
/** Sem ouvir nada por este tempo, em ms, o caminho não serve mais. */
const DEAF = 2600;
const CALM = 4000;
/** As primeiras medidas do relógio vêm depressa, e depois ele só se confere. */
const PACE = [250, 500, 1500] as const;
const SAMPLES = [4, 40] as const;
const TRIES = [0, 11_000, 18_000, 28_000, 48_000, 68_000];
const REOPEN = [300, 1000, 2000, 4000, 6000];
/** O máximo de recados por segundo que se aceita de cada vizinho. */
const FLOOD = 120;
const ENOUGH = GRACE + 10_000;

type Options<M> = {
  toy: string;
  read(value: unknown): M | null;
  /** Chegou alguém. É a hora de contar a ele o que só eu sei. */
  onCome?(life: string): void;
  /** Saiu de vez. Quem só caiu continua na roda por um tempo. */
  onGo?(life: string): void;
  onHear(from: string, message: M): void;
  onChange?(view: CrowdView): void;
  /** Para os testes. */
  url?: string;
  socket?(url: string): WebSocket;
};
type Line = { life: string; here: boolean; path: Path | null; direct: ReturnType<typeof createDirect>; post: ReturnType<typeof createPost>; first: boolean; heard: Record<Path, number>; pinged: Record<Path, number>; samples: number; born: number; tried: { at: number; count: number }; quota: { at: number; left: number } };

export const ALONE: CrowdView = { state: "off", why: null, room: null, code: null, me: null, mates: [], seat: 0 };

export function createCrowd<M>({ toy, read, onCome, onGo, onHear, onChange, url, socket: dial = (to) => new WebSocket(to) }: Options<M>) {
  let view = ALONE;
  let socket: WebSocket | null = null;
  let seat: { room: string; token: string; stun: string | null; run?: string } | null = null;
  let pair: string | undefined;
  let roster: Mate[] = [];
  const lines = new Map<string, Line>();
  const shared = createShared();
  let asked: Ask | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let reopen: ReturnType<typeof setTimeout> | undefined;
  let fresh: ReturnType<typeof setTimeout> | undefined;
  let dials = 0;
  let server = { heard: -Infinity, pinged: -Infinity };
  let want: Want = "auto";
  let rough: Rough | null = null;
  const later = new Set<ReturnType<typeof setTimeout>>();

  const publish = (next: Partial<CrowdView> = {}) => {
    const mates = roster.flatMap(({ life }) => (lines.has(life) ? [{ life, path: lines.get(life)!.path }] : []));
    const made = { ...view, mates, seat: Math.max(0, roster.findIndex(({ life }) => life === view.me)), ...next };
    if (JSON.stringify(made) === JSON.stringify(view)) return;
    view = made;
    onChange?.(view);
  };
  const ask = (what: Ask) => socket?.readyState === 1 && socket.send(JSON.stringify(what));
  const relayOpen = (line: Line) => socket?.readyState === 1 && line.here && !!seat;
  const opens = (line: Line, path: Path) => (path === "direct" ? line.direct.open : relayOpen(line));

  const put = (line: Line, path: Path, packet: Packet) => {
    const data = JSON.stringify(packet);
    const go = () => (path === "direct" ? line.direct.send(data, packet.k !== "sure" && packet.k !== "seen") : relayOpen(line) && ask({ do: "pass", data, to: line.life }));
    if (!rough) return void go();
    if (Math.random() < rough.loss) return;
    const wait = setTimeout(() => {
      later.delete(wait);
      go();
    }, rough.delay + Math.random() * rough.jitter);
    later.add(wait);
  };
  const route = (line: Line, now: number) => {
    const straight = line.direct.open && now - line.heard.direct < DEAF;
    const path: Path | null = want !== "relay" && straight ? "direct" : want !== "direct" && relayOpen(line) && now - Math.max(line.heard.relay, line.born) < DEAF * 2 ? "relay" : null;
    if (path === line.path) return;
    line.path = path;
    if (path) for (const packet of line.post.due(now, true)) put(line, path, packet);
    publish();
  };

  const take = (line: Line, path: Path, raw: unknown) => {
    const now = performance.now();
    if (now - line.quota.at > 1000) line.quota = { at: now, left: FLOOD };
    if (line.quota.left-- <= 0 || lines.get(line.life) !== line) return;
    const packet = readPacket(raw);
    if (!packet) return;
    line.heard[path] = now;
    const give = (body: unknown) => {
      const message = read(body);
      if (message !== null) onHear(line.life, message);
    };
    switch (packet.k) {
      case "ping":
        // Quem ainda não tem a hora comum não pode ser guia de ninguém.
        put(line, path, { k: "pong", at: packet.at, mine: now, ...(shared.settled ? { off: shared.offset } : {}) });
        break;
      case "pong":
        if (packet.off === undefined) break;
        shared.hear(line.life, packet.at, packet.mine, packet.off, now);
        line.samples++;
        if (!shared.settled) steer(now);
        break;
      case "seen":
        line.post.confirm(packet.seen);
        break;
      case "fast":
        give(packet.body);
        break;
      case "sure": {
        const ready = line.post.receive(packet);
        put(line, path, { k: "seen", seen: line.post.seen });
        ready.forEach(give);
      }
    }
    route(line, now);
  };

  const cut = (life: string) => {
    const line = lines.get(life);
    if (!line) return;
    line.direct.stop();
    lines.delete(life);
    shared.forget(life);
    onGo?.(life);
  };
  const join = (life: string) => {
    const born = performance.now();
    // Dos dois, propõe sempre o mesmo, sem precisar combinar nada.
    const first = view.me! < life;
    const line: Line = {
      life,
      here: true,
      path: null,
      direct: createDirect({ first, stun: seat?.stun ?? null, sign: (data) => ask({ do: "sign", data, to: life }), onPacket: (raw) => take(line, "direct", raw), onChange: () => tick() }),
      post: createPost(),
      first,
      heard: { direct: -Infinity, relay: -Infinity },
      pinged: { direct: -Infinity, relay: -Infinity },
      samples: 0,
      born,
      tried: { at: born, count: 0 },
      quota: { at: 0, left: FLOOD },
    };
    lines.set(life, line);
    route(line, born);
    onCome?.(life);
  };
  const steer = (now: number) => {
    const mine = roster.findIndex(({ life }) => life === view.me);
    if (mine >= 0) shared.steer(roster.slice(0, mine).map(({ life }) => life), now);
  };

  const hang = () => {
    clearTimeout(reopen);
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close();
    socket = null;
  };
  const end = (state: "off" | "over", why: CrowdView["why"] = null) => {
    clearInterval(timer);
    clearTimeout(fresh);
    timer = undefined;
    for (const wait of later) clearTimeout(wait);
    later.clear();
    hang();
    seat = asked = null;
    pair = undefined;
    for (const life of [...lines.keys()]) cut(life);
    roster = [];
    shared.reset();
    publish({ ...ALONE, state, why });
  };

  const listen = (said: Tell) => {
    server.heard = performance.now();
    switch (said.is) {
      case "room":
        seat = { room: said.room, token: said.seat, stun: said.stun, run: said.run };
        asked = null;
        dials = 0;
        publish({ state: "in", room: said.room, why: null });
        break;
      case "code":
        publish({ code: said.code });
        clearTimeout(fresh);
        fresh = setTimeout(() => view.code && ask({ do: "code" }), Math.max(1000, said.lasts - 5000));
        break;
      case "crowd": {
        // Enquanto a roda se refaz, quem ainda não voltou continua no lugar dele.
        const before = said.part ? roster : [];
        roster = [...before.map(({ life }) => said.mates.find((one) => one.life === life) ?? { life, here: false }), ...said.mates.filter(({ life }) => !before.some((one) => one.life === life))];
        pair = said.pair;
        // O lugar venceu e voltei como outra pessoa: as linhas antigas não servem.
        if (view.me !== said.me) {
          for (const life of [...lines.keys()]) cut(life);
          view = { ...view, me: said.me };
        }
        const others = roster.filter(({ life }) => life !== said.me);
        for (const life of [...lines.keys()]) if (!others.some((one) => one.life === life)) cut(life);
        for (const { life, here } of others) {
          if (!lines.has(life)) join(life);
          lines.get(life)!.here = here;
        }
        // Não cabe mais ninguém: o código sai da tela. Com uma vaga nova, ele volta.
        if (roster.length >= seatsOf(toy)) publish({ code: null });
        else if (!view.code) ask({ do: "code" });
        publish();
        tick();
        break;
      }
      case "sign":
        if (said.from) lines.get(said.from)?.direct.hear(said.data);
        break;
      case "pass": {
        const line = said.from && lines.get(said.from);
        if (line) take(line, "relay", said.data);
        break;
      }
      case "no": {
        // O serviço esqueceu a roda, mas os vizinhos continuam se ouvindo sem ele.
        if (!asked && [...lines.values()].some(({ path }) => path === "direct")) {
          seat = null;
          return hang();
        }
        const room = seat?.room;
        if (room && said.why === "lost" && !asked) {
          seat = null;
          // Com alguém na roda, a sala ainda pode estar lá. Sozinho, abre outra e mostra o convite novo.
          asked = lines.size ? { do: "join", toy, room } : { do: "open", toy };
          for (const life of [...lines.keys()]) cut(life);
          roster = [];
          publish({ state: "opening", code: null });
          return void ask(asked);
        }
        end("over", said.why);
      }
    }
  };

  const connect = () => {
    hang();
    const made = dial(url ?? meetingUrl());
    socket = made;
    server = { heard: performance.now(), pinged: performance.now() };
    made.onopen = () => {
      if (seat) ask({ do: "back", room: seat.room, seat: seat.token, ...(seat.run && pair ? { renew: { run: seat.run, pair, toy, first: !view.seat, place: view.seat } } : {}) });
      else if (asked) ask(asked);
    };
    made.onmessage = ({ data }) => {
      const said = readTell(data);
      if (said && socket === made) listen(said);
    };
    made.onclose = () => {
      if (socket !== made) return;
      socket = null;
      for (const line of lines.values()) line.here = false;
      if (!seat && !lines.size && dials >= 2) return end("over", "offline");
      reopen = setTimeout(connect, REOPEN[Math.min(dials++, REOPEN.length - 1)]);
      tick();
    };
  };

  const tick = () => {
    const now = performance.now();
    if (!timer) return;
    if (socket?.readyState === 1) {
      if (now - server.pinged > CALM) {
        server.pinged = now;
        ask({ do: "ping" });
      }
      // O celular acordou com uma conexão que já morreu e não sabe.
      if (now - server.heard > CALM * 2.2) connect();
    }
    for (const line of [...lines.values()]) {
      route(line, now);
      for (const path of ["direct", "relay"] as const) {
        if (!opens(line, path)) continue;
        const fast = line.samples < SAMPLES[0] ? PACE[0] : line.samples < SAMPLES[1] ? PACE[1] : PACE[2];
        if (now - line.pinged[path] < (path === "relay" && line.path === "direct" ? CALM : fast)) continue;
        line.pinged[path] = now;
        put(line, path, { k: "ping", at: now });
      }
      if (line.path) for (const packet of line.post.due(now)) put(line, line.path, packet);
      // Sem o serviço para dizer quem saiu, vale este prazo.
      if (!seat && now - Math.max(line.heard.direct, line.heard.relay, line.born) > ENOUGH) {
        cut(line.life);
        roster = roster.filter(({ life }) => life !== line.life);
        publish();
        continue;
      }
      const fine = line.direct.open && now - line.heard.direct < DEAF;
      if (fine) line.tried = { at: now, count: 1 };
      else if (line.first && want !== "relay" && relayOpen(line) && now - line.tried.at >= TRIES[Math.min(line.tried.count, TRIES.length - 1)]) {
        line.tried = { at: now, count: line.tried.count + 1 };
        line.direct.start();
      }
    }
    steer(now);
  };

  /** A rede mudou ou a tela acendeu: não espera o próximo prazo. */
  const hurry = () => {
    if (!timer || document.hidden) return;
    if (socket?.readyState !== 1 || performance.now() - server.heard > CALM * 1.5) {
      dials = 0;
      connect();
    }
    tick();
  };
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", hurry);
    addEventListener("online", hurry);
  }
  const begin = (first: Ask) => {
    end("off");
    asked = first;
    dials = 0;
    timer = setInterval(tick, TICK);
    publish({ state: "opening", why: null });
    connect();
  };
  const leave = () => {
    if (seat) ask({ do: "leave" });
    end("off");
  };

  return {
    get view() {
      return view;
    },
    open: () => begin({ do: "open", toy }),
    join: (to: { room: string } | { code: string }) => begin({ do: "join", toy, ...to }),
    leave,
    /** Um recado que não pode se perder nem repetir, para um vizinho ou para todos. */
    send(body: M, to?: string) {
      if (JSON.stringify(body).length > LARGEST_BODY) return;
      for (const line of lines.values()) {
        if (to && line.life !== to) continue;
        const packet = line.post.send(body, performance.now());
        if (line.path) put(line, line.path, packet);
      }
    },
    /** A hora que a roda inteira tem em comum, em ms. */
    now: () => shared.at(performance.now()),
    /** Já dá para tocar no tempo dos outros. */
    get settled() {
      return shared.settled;
    },
    want(path: Want) {
      want = path;
      tick();
    },
    rough: (next: Rough | null) => void (rough = next),
    round: (life: string) => shared.round(life),
    stop() {
      leave();
      if (typeof document === "undefined") return;
      document.removeEventListener("visibilitychange", hurry);
      removeEventListener("online", hurry);
    },
  };
}
export type Crowd<M> = ReturnType<typeof createCrowd<M>>;
