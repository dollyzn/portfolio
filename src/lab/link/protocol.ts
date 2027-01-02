/**
 * O que os aparelhos e o serviço de encontro dizem um ao outro. Os dois lados leem
 * daqui, e nenhum confia no que chega: tudo passa por um leitor antes de ser usado.
 */

/** O endereço do serviço, no mesmo domínio do site. */
export const MEETING_PATH = "/encontro";
/** Sem vogais, nem letras e números que se confundem: não forma palavra nem dúvida. */
export const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ";
export const CODE_LENGTH = 6;
/** O maior recado, em caracteres. Uma apresentação do WebRTC cabe com folga. */
export const LARGEST = 12_000;
/** O maior recado dos experimentos. */
export const LARGEST_BODY = 4_000;
/** Quanto o serviço guarda o lugar de quem caiu. */
export const GRACE = 120_000;

/** Quantos cabem em uma sala. Só quem está nesta lista aceita mais de dois. */
const SEATS: Readonly<Record<string, number>> = { vagalumes: 6 };
export const seatsOf = (toy: string) => (Object.hasOwn(SEATS, toy) ? SEATS[toy] : 2);

const ROOM = /^[\w-]{22}$/;
const TOY = /^[a-z]{2,12}$/;
const record = (value: unknown) => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const text = (value: unknown, most: number) => typeof value === "string" && value.length > 0 && value.length <= most;

export const isRoom = (value: unknown): value is string => typeof value === "string" && ROOM.test(value);
/** Aceita o código como a pessoa digita: minúsculas, espaços e traço. */
export const readCode = (typed: string) => {
  const code = typed.toUpperCase().replace(/[\s-]/g, "");
  return code.length === CODE_LENGTH && [...code].every((letter) => CODE_LETTERS.includes(letter)) ? code : null;
};

/**
 * O que refaz a sala de dois quando o serviço reinicia e esquece tudo. `run` diz qual
 * partida do serviço fez a sala: se for a de agora, ela acabou mesmo e não volta. `pair`
 * só os dois sentados conhecem, não está no convite e muda quando entra outra pessoa.
 */
export type Renew = { run: string; pair: string; toy: string; first: boolean; /** Em uma roda, o lugar na fila de chegada. */ place?: number };

/** Do aparelho para o serviço. */
export type Ask =
  | { do: "open"; toy: string }
  | { do: "join"; toy: string; room: string }
  | { do: "join"; toy: string; code: string }
  /** Voltar depois de uma queda, com a prova de que o lugar é seu. `renew` só serve se o serviço reiniciou. */
  | { do: "back"; room: string; seat: string; renew?: Renew }
  | { do: "code" | "leave" | "ping" }
  /** A apresentação entre os dois aparelhos. */
  | { do: "sign"; data: string; to?: string }
  /** O plano B: o serviço só repassa, sem olhar. Em uma roda, `to` diz para quem. */
  | { do: "pass"; data: string; to?: string };

export const WHYS = ["lost", "full", "toy", "tries", "busy"] as const;
/** Quem está em uma roda, do que chegou primeiro ao último. */
export type Mate = { life: string; here: boolean };

/** lost: sala ou código não existe mais. full: não cabe mais ninguém. toy: é de outro experimento. tries: tentativas demais. busy: serviço cheio. */
export type Why = (typeof WHYS)[number];

/** Do serviço para o aparelho. */
export type Tell =
  /** `first` marca quem está há mais tempo: é ele quem propõe a conexão e dá as contas certas. */
  | { is: "room"; room: string; seat: string; first: boolean; stun: string | null; run?: string }
  | { is: "code"; code: string; lasts: number }
  /** `life` muda quando é outra pessoa no lugar, e fica igual em quem só caiu e voltou. */
  | { is: "peer"; here: boolean; life: string; first: boolean; pair?: string }
  /** A roda inteira, a cada entrada, queda ou saída. `me` é quem ouve. Com `part`, o serviço acabou de reiniciar e ainda falta gente voltar. */
  | { is: "crowd"; me: string; mates: Mate[]; pair?: string; part?: true }
  | { is: "gone" | "pong" }
  | { is: "sign"; data: string; from?: string }
  | { is: "pass"; data: string; from?: string }
  | { is: "no"; why: Why };

const isLife = (value: unknown): value is string => text(value, 40);
const readMates = (value: unknown): Mate[] | null => {
  if (!Array.isArray(value) || !value.length || value.length > 12) return null;
  const mates = value.map(record).map((one) => (one && isLife(one.life) && typeof one.here === "boolean" ? { life: one.life, here: one.here } : null));
  return mates.every((one) => one !== null) ? mates : null;
};
const readRenew = (value: unknown): Renew | null => {
  const said = record(value);
  if (!said) return null;
  const { run, pair, toy, first, place } = said;
  if (place !== undefined && !(Number.isSafeInteger(place) && (place as number) >= 0 && (place as number) < 12)) return null;
  return isRoom(run) && isRoom(pair) && typeof toy === "string" && TOY.test(toy) && typeof first === "boolean" ? { run, pair, toy, first, ...(place === undefined ? {} : { place: place as number }) } : null;
};
const parsed = (raw: unknown) => {
  if (typeof raw !== "string" || raw.length > LARGEST) return null;
  try {
    return record(JSON.parse(raw));
  } catch {
    return null;
  }
};

export function readAsk(raw: unknown): Ask | null {
  const said = parsed(raw);
  if (!said) return null;
  const { toy, room, seat, code, data, renew, to } = said;
  const game = typeof toy === "string" && TOY.test(toy) ? toy : null;
  switch (said.do) {
    case "open":
      return game ? { do: "open", toy: game } : null;
    case "join":
      if (!game) return null;
      if (isRoom(room)) return { do: "join", toy: game, room };
      return typeof code === "string" && readCode(code) === code ? { do: "join", toy: game, code } : null;
    case "back": {
      if (!isRoom(room) || !isRoom(seat)) return null;
      if (renew === undefined) return { do: "back", room, seat };
      const again = readRenew(renew);
      return again && { do: "back", room, seat, renew: again };
    }
    case "code":
    case "leave":
    case "ping":
      return { do: said.do };
    case "sign":
    case "pass":
      if (!text(data, LARGEST) || (to !== undefined && !isLife(to))) return null;
      return { do: said.do, data: data as string, ...(to === undefined ? {} : { to }) };
    default:
      return null;
  }
}

export function readTell(raw: unknown): Tell | null {
  const said = parsed(raw);
  if (!said) return null;
  const { room, seat, first, stun, code, lasts, here, life, data, why, run, pair, me, mates, from, part } = said;
  switch (said.is) {
    case "room":
      return isRoom(room) && isRoom(seat) && typeof first === "boolean" ? { is: "room", room, seat, first, stun: typeof stun === "string" && /^stun:[\w.:[\]-]{1,120}$/.test(stun) ? stun : null, ...(isRoom(run) ? { run } : {}) } : null;
    case "code":
      return typeof code === "string" && readCode(code) === code && typeof lasts === "number" ? { is: "code", code, lasts } : null;
    case "peer":
      return typeof here === "boolean" && typeof first === "boolean" && text(life, 40) ? { is: "peer", here, first, life: life as string, ...(isRoom(pair) ? { pair } : {}) } : null;
    case "crowd": {
      const all = readMates(mates);
      return all && isLife(me) && all.some((one) => one.life === me) ? { is: "crowd", me, mates: all, ...(isRoom(pair) ? { pair } : {}), ...(part === true ? { part } : {}) } : null;
    }
    case "gone":
    case "pong":
      return { is: said.is };
    case "sign":
    case "pass":
      if (!text(data, LARGEST) || (from !== undefined && !isLife(from))) return null;
      return { is: said.is, data: data as string, ...(from === undefined ? {} : { from }) };
    case "no":
      return WHYS.includes(why as Why) ? { is: "no", why: why as Why } : null;
    default:
      return null;
  }
}

/** O envelope de um recado entre os dois aparelhos, igual pelos dois caminhos. */
export type Packet =
  /** Certo: tem número, é confirmado e chega uma vez só, na ordem. `seen` confirma o que já veio do outro. */
  | { k: "sure"; n: number; seen: number; body: unknown }
  | { k: "seen"; seen: number }
  /** Ligeiro: se perder, perdeu. O número serve para contar as perdas. */
  | { k: "fast"; n: number; body: unknown }
  /** Ida e volta, para medir o atraso e acertar os relógios. */
  | { k: "ping"; at: number }
  | { k: "pong"; at: number; mine: number; /** Em uma roda, quanto somar a `mine` para ter a hora comum. */ off?: number }
  /** O caminho que o outro aparelho pediu no diagnóstico. */
  | { k: "want"; path: Want };
export const WANTS = ["auto", "direct", "relay"] as const;
export type Want = (typeof WANTS)[number];
export type Path = Exclude<Want, "auto">;

const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
export function readPacket(raw: unknown): Packet | null {
  if (typeof raw === "string" && raw.length > LARGEST_BODY + 200) return null;
  const said = parsed(raw);
  if (!said) return null;
  const { n, seen, at, mine, path, body, off } = said;
  switch (said.k) {
    case "sure":
      return count(n) && count(seen) && body !== undefined ? { k: "sure", n, seen, body } : null;
    case "seen":
      return count(seen) ? { k: "seen", seen } : null;
    case "fast":
      return count(n) && body !== undefined ? { k: "fast", n, body } : null;
    case "ping":
      return Number.isFinite(at) ? { k: "ping", at: at as number } : null;
    case "pong":
      return Number.isFinite(at) && Number.isFinite(mine) && (off === undefined || Number.isFinite(off)) ? { k: "pong", at: at as number, mine: mine as number, ...(off === undefined ? {} : { off: off as number }) } : null;
    case "want":
      return WANTS.includes(path as Want) ? { k: "want", path: path as Want } : null;
    default:
      return null;
  }
}
