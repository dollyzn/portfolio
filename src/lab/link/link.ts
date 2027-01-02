import { createDirect } from "./direct.ts";
import { createClock, createPost, createTally } from "./post.ts";
import { GRACE, LARGEST_BODY, MEETING_PATH, readPacket, readTell, type Ask, type Packet, type Path, type Tell, type Want, type Why } from "./protocol.ts";

/**
 * A ligação entre dois aparelhos. Quem usa só manda e recebe recados: se eles vão
 * direto, pelo WebRTC, ou pela VPS, é assunto daqui. Os dois caminhos podem trocar no
 * meio de uma conversa sem perder nem repetir nenhum recado certo.
 */
export type LinkState =
  | "off"
  /** Falando com o serviço. */
  | "opening"
  /** Convite na tela, à espera do outro. */
  | "waiting"
  /** O outro chegou, falta a primeira resposta dele. */
  | "meeting"
  | "on"
  /** Caiu, e está voltando. */
  | "away"
  /** O outro saiu de vez. */
  | "alone"
  /** A sala acabou ou não abriu. */
  | "over";
export type LinkView = { state: LinkState; why: Why | "offline" | null; room: string | null; code: string | null; path: Path | null; want: Want; first: boolean };
export type Rough = { delay: number; jitter: number; loss: number };
export type LinkStats = { round: number | null; sent: number; got: number; lost: number; of: number; again: number; pending: number; bad: number; direct: string; server: boolean };

const TICK = 250;
/** Sem ouvir nada por este tempo, o caminho não serve mais. */
const DEAF = 2600;
/** Com a direta boa, a VPS só confirma de vez em quando que continua ali. */
const CALM = 4000;
/** Quanto esperar a direta abrir antes de tentar outra vez. */
const TRY = 8000;
const TRIES = [3000, 10_000, 20_000, 40_000, 60_000];
const REOPEN = [300, 1000, 2000, 4000, 6000];
/** O máximo de recados por segundo que se aceita do outro aparelho. */
const FLOOD = 400;
/** Só o serviço decide quando alguém saiu de vez. Sem ele, vale este prazo. */
const ENOUGH = GRACE + 10_000;

type Options<M> = {
  /** O nome do experimento: um convite do lago não abre o piano. */
  toy: string;
  /** Lê o que o outro mandou. O que não fizer sentido volta vazio e some aqui. */
  read(value: unknown): M | null;
  /** Encontrou alguém novo. `first` é quem dá as contas certas. */
  onMeet?(first: boolean): void;
  /** O outro saiu de vez, ou a sala acabou. */
  onPart?(): void;
  onHear(message: M): void;
  onChange?(view: LinkView): void;
  /** A voz do outro chegou, ou parou de chegar. Só existe pelo caminho direto. */
  onVoice?(voice: MediaStream | null): void;
  /** Para os testes. */
  url?: string;
  socket?(url: string): WebSocket;
};

export const meetingUrl = () => Object.assign(new URL(MEETING_PATH, location.href), { protocol: location.protocol === "https:" ? "wss:" : "ws:" }).href;

export function createLink<M>({ toy, read, onMeet, onPart, onHear, onChange, onVoice, url, socket: dial = (to) => new WebSocket(to) }: Options<M>) {
  const clear: LinkView = { state: "off", why: null, room: null, code: null, path: null, want: "auto", first: false };
  let view = clear;
  let socket: WebSocket | null = null;
  let seat: { room: string; token: string; stun: string | null; run?: string } | null = null;
  /** O outro: quem é, e se o serviço ainda o vê. */
  let peer: { life: string; here: boolean; pair?: string } | null = null;
  let direct: ReturnType<typeof createDirect> | null = null;
  let voice: MediaStreamTrack | null = null;
  let post = createPost();
  let tally = createTally();
  const clock = createClock();
  let theirWant: Want = "auto";
  let rough: Rough | null = null;
  let heard = { direct: -Infinity, relay: -Infinity, server: -Infinity };
  let pinged = { direct: -Infinity, relay: -Infinity, server: -Infinity };
  let counts = { sent: 0, got: 0, again: 0, bad: 0, fast: 0 };
  let quota = { at: 0, left: FLOOD };
  let asked: Ask | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let reopen: ReturnType<typeof setTimeout> | undefined;
  let fresh: ReturnType<typeof setTimeout> | undefined;
  let dials = 0;
  let attempt = { at: -Infinity, count: 0 };
  let silentSince = 0;
  const later = new Set<ReturnType<typeof setTimeout>>();

  const change = (next: Partial<LinkView>) => {
    if (Object.entries(next).every(([name, value]) => view[name as keyof LinkView] === value)) return;
    view = { ...view, ...next };
    onChange?.(view);
  };
  const ask = (what: Ask) => socket?.readyState === 1 && socket.send(JSON.stringify(what));
  const relayOpen = () => socket?.readyState === 1 && !!peer?.here && !!seat;

  const put = (path: Path, packet: Packet) => {
    const data = JSON.stringify(packet);
    const go = () => (path === "direct" ? direct?.send(data, packet.k !== "sure" && packet.k !== "seen") : relayOpen() && ask({ do: "pass", data }));
    counts.sent++;
    if (!rough) return void go();
    if (Math.random() < rough.loss) return;
    const wait = setTimeout(() => {
      later.delete(wait);
      go();
    }, rough.delay + Math.random() * rough.jitter);
    later.add(wait);
  };

  /** Escolhe o caminho: a direta quando ela responde, a VPS enquanto isso. */
  const route = (now: number) => {
    const want = view.want !== "auto" ? view.want : theirWant;
    const straight = direct?.open && now - heard.direct < DEAF;
    const path: Path | null = want !== "relay" && straight ? "direct" : want !== "direct" && relayOpen() ? "relay" : null;
    if (path === view.path) return;
    change({ path });
    if (!path) return;
    for (const packet of post.due(now, true)) {
      counts.again++;
      put(path, packet);
    }
  };

  const hang = () => {
    clearTimeout(reopen);
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close();
    socket = null;
  };
  const part = () => {
    direct?.stop();
    direct = null;
    const met = !!peer;
    peer = null;
    if (met) onPart?.();
  };
  const end = (state: "off" | "over", why: LinkView["why"] = null) => {
    clearInterval(timer);
    clearTimeout(fresh);
    timer = undefined;
    for (const wait of later) clearTimeout(wait);
    later.clear();
    hang();
    seat = asked = null;
    part();
    change({ ...clear, want: view.want, state, why });
  };

  const meet = (life: string, first: boolean) => {
    direct?.stop();
    post = createPost();
    tally = createTally();
    clock.reset();
    theirWant = "auto";
    heard = { ...heard, direct: -Infinity, relay: -Infinity };
    pinged = { ...pinged, direct: -Infinity, relay: -Infinity };
    counts = { sent: 0, got: 0, again: 0, bad: 0, fast: 0 };
    attempt = { at: -Infinity, count: 0 };
    silentSince = performance.now();
    peer = { life, here: true };
    direct = createDirect({ first, stun: seat?.stun ?? null, sign: (data) => ask({ do: "sign", data }), onPacket: (raw) => take("direct", raw), onChange: () => tick(), onVoice });
    direct.talk(voice);
    change({ state: "meeting", first, code: null, path: null });
    onMeet?.(first);
  };

  const take = (path: Path, raw: unknown) => {
    const now = performance.now();
    if (now - quota.at > 1000) quota = { at: now, left: FLOOD };
    if (quota.left-- <= 0 || !peer) return;
    const packet = readPacket(raw);
    if (!packet) return void counts.bad++;
    heard[path] = silentSince = now;
    counts.got++;
    const give = (body: unknown) => {
      const message = read(body);
      if (message !== null) onHear(message);
      else counts.bad++;
    };
    switch (packet.k) {
      case "ping":
        put(path, { k: "pong", at: packet.at, mine: now });
        break;
      case "pong":
        clock.feed(packet.at, packet.mine, now);
        break;
      case "want":
        theirWant = packet.path;
        break;
      case "seen":
        post.confirm(packet.seen);
        break;
      case "fast":
        if (tally.feed(packet.n)) give(packet.body);
        break;
      case "sure": {
        const ready = post.receive(packet);
        put(path, { k: "seen", seen: post.seen });
        ready.forEach(give);
      }
    }
    route(now);
    if (peer && view.state !== "on" && clock.ready && view.path) change({ state: "on" });
  };

  const listen = (said: Tell) => {
    heard.server = performance.now();
    switch (said.is) {
      case "room":
        seat = { room: said.room, token: said.seat, stun: said.stun, run: said.run };
        asked = null;
        dials = 0;
        change({ room: said.room, why: null, ...(peer ? {} : { state: "waiting" }) });
        break;
      case "code":
        change({ code: said.code });
        // Com o convite na tela, o código se renova um pouco antes de vencer.
        clearTimeout(fresh);
        fresh = setTimeout(() => view.code && ask({ do: "code" }), said.lasts - 5000);
        break;
      case "peer":
        if (!peer || peer.life !== said.life) {
          // Trocou a pessoa sem ninguém avisar que a antiga saiu.
          if (peer) part();
          meet(said.life, said.first);
        }
        if (peer) Object.assign(peer, { here: said.here, pair: said.pair });
        tick();
        break;
      case "gone":
        if (peer) {
          part();
          change({ state: "alone", path: null });
        } else if (view.state !== "waiting") change({ state: "alone", path: null });
        break;
      case "sign":
        direct?.hear(said.data);
        break;
      case "pass":
        take("relay", said.data);
        break;
      case "no": {
        // O serviço esqueceu a sala, mas os dois continuam se ouvindo sem ele.
        if (peer && view.path === "direct") {
          seat = null;
          return hang();
        }
        const room = seat?.room;
        // O serviço reiniciou com o convite ainda na tela: mostra um novo, sem ninguém pedir.
        if (room && said.why === "lost" && !asked && !peer && view.state === "waiting" && view.code) {
          seat = null;
          asked = { do: "open", toy };
          return void ask(asked);
        }
        // O lugar venceu enquanto a tela estava bloqueada: a sala ainda pode estar lá.
        if (room && said.why === "lost" && !asked) {
          seat = null;
          part();
          asked = { do: "join", toy, room };
          change({ state: "opening", path: null });
          ask(asked);
          return;
        }
        end("over", said.why);
      }
    }
  };

  const connect = () => {
    hang();
    const line = dial(url ?? meetingUrl());
    socket = line;
    heard.server = pinged.server = performance.now();
    line.onopen = () => {
      if (seat) ask({ do: "back", room: seat.room, seat: seat.token, ...(seat.run && peer?.pair ? { renew: { run: seat.run, pair: peer.pair, toy, first: view.first } } : {}) });
      else if (asked) ask(asked);
    };
    line.onmessage = ({ data }) => {
      const said = readTell(data);
      if (said && socket === line) listen(said);
    };
    line.onclose = () => {
      if (socket !== line) return;
      socket = null;
      // Sem o serviço, ninguém sabe do outro por ele: só quando os dois voltarem.
      if (peer) peer.here = false;
      // Nunca chegou a entrar: melhor dizer logo do que insistir em silêncio.
      if (!seat && !(peer && view.path) && dials >= 2) return end("over", "offline");
      reopen = setTimeout(connect, REOPEN[Math.min(dials++, REOPEN.length - 1)]);
      tick();
    };
  };

  const tick = () => {
    const now = performance.now();
    if (!timer) return;
    if (socket?.readyState === 1) {
      if (now - pinged.server > CALM) {
        pinged.server = now;
        ask({ do: "ping" });
      }
      // O celular acordou com uma conexão que já morreu e não sabe.
      if (now - heard.server > CALM * 2.2) connect();
    }
    if (!peer) return;
    route(now);
    for (const path of ["direct", "relay"] as const) {
      const open = path === "direct" ? direct?.open : relayOpen();
      if (!open) continue;
      const pace = path === "relay" && view.path === "direct" ? CALM : clock.ready ? 1000 : TICK;
      if (now - pinged[path] < pace) continue;
      pinged[path] = now;
      put(path, { k: "ping", at: now });
      if (view.want !== "auto") put(path, { k: "want", path: view.want });
    }
    if (view.path)
      for (const packet of post.due(now)) {
        counts.again++;
        put(view.path, packet);
      }
    if (view.state === "on" && (!view.path || now - silentSince > DEAF)) change({ state: "away" });
    if (now - silentSince > ENOUGH) return end("over", "lost");
    // A direta não abriu, ou caiu: tenta de novo, cada vez mais espaçado.
    const fine = direct?.open && now - heard.direct < DEAF;
    if (fine) attempt.count = 0;
    else if (view.first && relayOpen() && now - attempt.at > (attempt.count ? TRY + TRIES[Math.min(attempt.count, TRIES.length) - 1] : 0)) {
      attempt = { at: now, count: attempt.count + 1 };
      direct?.start();
    }
  };

  /** A rede mudou ou a tela acendeu: não espera o próximo prazo. */
  const hurry = () => {
    if (!timer || document.hidden) return;
    const now = performance.now();
    if (socket?.readyState !== 1 || now - heard.server > CALM * 1.5) {
      dials = 0;
      connect();
    }
    if (peer && relayOpen() && !(direct?.open && now - heard.direct < DEAF)) {
      attempt = { at: now, count: 1 };
      direct?.start();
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
    change({ state: "opening", why: null });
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
    /** Um recado que não pode se perder nem repetir, entregue na ordem. */
    send(body: M) {
      if (!peer || JSON.stringify(body).length > LARGEST_BODY) return false;
      const packet = post.send(body, performance.now());
      if (view.path) put(view.path, packet);
      return true;
    },
    /** Um recado que só vale agora: se perder, o próximo resolve. */
    cast(body: M) {
      if (view.path) put(view.path, { k: "fast", n: ++counts.fast, body });
    },
    /** O relógio que os dois aparelhos têm em comum, em milissegundos. */
    now: () => performance.now() + (view.first ? 0 : clock.gap),
    /** A minha voz, que só sai pelo caminho direto. Vazio, cala. */
    talk(track: MediaStreamTrack | null) {
      voice = track;
      direct?.talk(track);
    },
    want(path: Want) {
      change({ want: path });
      for (const way of ["direct", "relay"] as const) put(way, { k: "want", path });
      if (path === "direct" && !direct?.open) direct?.start();
      tick();
    },
    /** Rede ruim de mentira, para o diagnóstico e os testes. */
    rough: (next: Rough | null) => void (rough = next),
    stats(): LinkStats {
      const { missing, of } = tally.lost;
      return { round: clock.round, sent: counts.sent, got: counts.got, lost: missing, of, again: counts.again, pending: post.pending, bad: counts.bad, direct: direct?.state ?? "closed", server: socket?.readyState === 1 };
    },
    stop() {
      leave();
      if (typeof document === "undefined") return;
      document.removeEventListener("visibilitychange", hurry);
      removeEventListener("online", hurry);
    },
  };
}
export type Link<M> = ReturnType<typeof createLink<M>>;
