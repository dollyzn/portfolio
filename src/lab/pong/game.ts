/** As regras, sem tela e sem som. Os tempos são em segundos, no relógio que os dois lados dividem. */
export type Who = 0 | 1;
export type Touch = "serve" | "soft" | "good" | "perfect";
/** Uma viagem da bola, da raquete de um até a do outro. */
export type Ball = {
  /** A conta das batidas do jogo inteiro: um recado repetido ou atrasado não conta duas vezes. */
  n: number;
  from: Who;
  at: number;
  long: number;
  /** De que lado ela chega, visto por quem recebe: -1 é a esquerda. */
  lane: number;
  touch: Touch;
};
export type Mail = { t: "hello"; n: number; score: [number, number]; server: Who; over: boolean } | { t: "hit"; n: number; at: number; long: number; lane: number; touch: Touch } | { t: "miss"; n: number; at: number } | { t: "again"; n: number };
export type Phase = /** À espera da conta do outro aparelho. */ "wait" | "serve" | "fly" | "point" | "over";

/** Quantos pontos fecham um jogo: ele cabe em dois minutos. */
export const GOAL = 5;
/** Onde, no caminho, a bola quica na mesa. Dali até a raquete é sempre o mesmo compasso, e é ele que se aprende. */
export const BOUNCE = 0.62;
const SLOW = 1.5;
const FAST = 0.84;
const WIDE = 0.2;
const TIGHT = 0.07;
export const PERFECT = 0.045;
/** Antes disto, mexer a raquete é só se ajeitar. */
const EAGER = 0.42;
/** Com o celular na mão, o braço se arma antes de bater: só o que vem perto da bola conta. */
export const ARMED = 0.3;
/** O respiro entre um ponto e o próximo saque. */
const BREATH = 1.7;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** A folga para acertar, em segundos para cada lado. Aperta conforme a troca cresce, e afrouxa para quem está errando. */
export const roomOf = (rally: number, ease: number) => (TIGHT + (WIDE - TIGHT) * 0.91 ** rally) * (1 + ease * 0.35);
/**
 * De quando até quando a batida vale, em segundos ao redor da chegada. Com o celular na mão a folga é maior, e maior ainda depois da hora:
 * o braço demora mais do que o dedo, e o sensor só conta quando ele já saiu do lugar.
 */
export const windowOf = (room: number, loose: boolean): readonly [early: number, late: number] => (loose ? [room * 1.1 + 0.015, room * 1.2 + 0.03] : [room, room]);
/** Quanto tempo antes da hora o aparelho avisa na mão. É sempre o mesmo, e sempre depois do quique: é isso que o torna um compasso. */
export const CUE = 0.27;
/** Quanto a próxima viagem dura. */
export const longOf = (rally: number, touch: Touch) => clamp(SLOW * 0.958 ** rally * (touch === "perfect" ? 0.9 : touch === "soft" ? 1.12 : 1), FAST, 1.7);
export const arrival = ({ at, long }: Ball) => at + long;

export const dice = (seed: number) => {
  let value = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
};

/** Cada adversário erra do seu jeito: `wobble` é o tremor da mão, em segundos, e `nerve` é o quanto a troca longa o atrapalha. */
export const RIVALS = {
  lurdes: { wobble: 0.064, nerve: 0.05, lean: 0.015, boast: 0.12, size: 0.3, talk: 0.5 },
  tonho: { wobble: 0.05, nerve: 0.055, lean: -0.03, boast: 0.4, size: 0.95, talk: 0.75 },
  wall: { wobble: 0.042, nerve: 0.022, lean: 0, boast: 0, size: 0.5, talk: 0 },
} as const;
export type RivalId = keyof typeof RIVALS;

export type Event =
  /** A bola saiu de uma raquete. Quem ouve desenha o caminho e toca o quique na hora certa. */
  | { kind: "fly"; ball: Ball; rally: number }
  /** A raquete passou no vazio. */
  | { kind: "whiff"; who: Who }
  | { kind: "point"; who: Who; /** Como foi perdido. */ how: "early" | "late"; rally: number; lane: number; at: number }
  | { kind: "turn"; who: Who }
  | { kind: "over"; who: Who };

type Options = {
  /** Vazio quando do outro lado há uma pessoa. */
  rival: RivalId | null;
  /** Entre dois aparelhos, o primeiro a chegar saca. */
  first?: boolean;
  seed: number;
  onEvent(event: Event): void;
  send?(mail: Mail): void;
  /** A batida vem do movimento do celular? */
  loose?(): boolean;
};
export type Match = ReturnType<typeof createMatch>;

export function createMatch({ rival, first = true, seed, onEvent, send, loose = () => false }: Options) {
  const next = dice(seed);
  /** Uma medida que quase sempre é pequena e às vezes não é, como a mão de alguém. */
  const shaky = () => (next() + next() + next() + next() - 2) * 1.73;
  let phase: Phase = rival ? "serve" : "wait";
  let score: [number, number] = [0, 0];
  let server: Who = first ? 0 : 1;
  let n = 0;
  let ball: Ball | null = null;
  let rally = 0;
  /** De 0 a 1: sobe quando a pessoa erra seguido, e desce quando acerta. Entre duas pessoas, ninguém ganha ajuda. */
  let ease = 0;
  /** Quando o adversário vai bater, ou sacar. */
  let plan: number | null = null;
  let resume: number | null = null;
  let swung = -Infinity;
  /** Uma raquetada por bola: bater sem parar não é jogar. */
  let missed = 0;
  /** A bola em que o braço se mexeu antes da hora: a primeira vez é se armar, e não errar. */
  let strayed = 0;
  const mine = (): readonly [early: number, late: number] => windowOf(roomOf(rally, ease), loose());

  const launch = (from: Who, at: number, touch: Touch, lane: number, long = longOf(rally, touch)) => {
    ball = { n: ++n, from, at, long, lane, touch };
    phase = "fly";
    plan = null;
    onEvent({ kind: "fly", ball, rally });
    if (from === 0) send?.({ t: "hit", n, at, long, lane, touch });
    if (from === 0 && rival) {
      const { wobble, nerve, lean, boast } = RIVALS[rival];
      // Bola rápida e troca longa deixam qualquer um nervoso. Quem se exibe erra mais depois de um acerto perfeito.
      const nervous = 1 + nerve * rally + (touch === "perfect" ? 0.35 + boast * 0.4 : 0);
      plan = arrival(ball) + lean + shaky() * wobble * nervous;
    }
  };
  const lose = (who: Who, how: "early" | "late", at: number) => {
    const winner: Who = who ? 0 : 1;
    score = winner ? [score[0], score[1] + 1] : [score[0] + 1, score[1]];
    const lane = ball?.lane ?? 0;
    [ball, plan] = [null, null];
    // Quem errou saca: nunca é preciso esperar para voltar a jogar.
    server = who;
    phase = "point";
    resume = at + BREATH;
    if (rival) ease = clamp(ease + (who === 0 ? 0.3 : -0.2), 0, 1);
    onEvent({ kind: "point", who: winner, how, rally, lane, at });
    if (Math.max(...score) >= GOAL) {
      [phase, resume] = ["over", null];
      onEvent({ kind: "over", who: winner });
    }
    rally = 0;
  };
  /** O acerto vira velocidade e lado: cedo demais cruza, tarde demais abre. */
  const touchOf = (gap: number, room: number): Touch => (Math.abs(gap) <= PERFECT ? "perfect" : Math.abs(gap) > room * 0.68 ? "soft" : "good");

  return {
    get phase() {
      return phase;
    },
    get score(): readonly [number, number] {
      return score;
    },
    get server() {
      return server;
    },
    get ball() {
      return ball;
    },
    get rally() {
      return rally;
    },
    get ease() {
      return ease;
    },
    /** A pessoa mexeu a raquete. Devolve o que aconteceu, para quem quiser responder na hora. */
    swing(at: number): "serve" | "hit" | "whiff" | "again" | null {
      if (at - swung < 0.12) return null;
      swung = at;
      if (phase === "over") return "again";
      if (phase === "serve") {
        if (server !== 0) return null;
        rally = 0;
        launch(0, at, "serve", (next() - 0.5) * 0.9);
        return "serve";
      }
      if (phase !== "fly" || !ball || ball.from === 0 || missed === ball.n) return null;
      const gap = at - arrival(ball);
      const [early, late] = mine();
      if (gap < -Math.max(loose() ? ARMED : EAGER, early)) return null;
      if (gap < -early && loose() && strayed !== ball.n) {
        strayed = ball.n;
        return null;
      }
      const room = gap < 0 ? early : late;
      if (Math.abs(gap) > room) {
        missed = ball.n;
        onEvent({ kind: "whiff", who: 0 });
        return "whiff";
      }
      rally++;
      ease = clamp(ease - 0.06, 0, 1);
      launch(0, at, touchOf(gap, room), clamp(gap / room, -1, 1));
      return "hit";
    },
    /** A bola está ao alcance da raquete? */
    near(at: number) {
      if (phase !== "fly" || ball?.from !== 1 || missed === ball.n) return false;
      const [early, late] = mine();
      return at > arrival(ball) - early && at < arrival(ball) + late;
    },
    step(now: number) {
      if (phase === "point" && resume !== null && now >= resume) {
        phase = "serve";
        resume = null;
        onEvent({ kind: "turn", who: server });
      }
      if (phase === "serve" && server === 1 && rival) {
        plan ??= now + 0.9 + next() * 0.9;
        if (now >= plan) launch(1, plan, "serve", (next() - 0.5) * 1.1);
        return;
      }
      if (phase !== "fly" || !ball) return;
      if (ball.from === 1) {
        // Passou da raquete: o ponto é do outro.
        const at = arrival(ball) + mine()[1];
        if (now > at) {
          send?.({ t: "miss", n: ball.n, at });
          lose(0, missed === ball.n || strayed === ball.n ? "early" : "late", at);
        }
        return;
      }
      if (!rival || plan === null) return;
      const room = roomOf(rally, 0);
      const gap = plan - arrival(ball);
      if (Math.abs(gap) > room) {
        if (now < arrival(ball) + room) return;
        onEvent({ kind: "whiff", who: 1 });
        return lose(1, gap < 0 ? "early" : "late", arrival(ball) + room);
      }
      if (now < plan) return;
      rally++;
      launch(1, plan, touchOf(gap, room), clamp(gap / room, -1, 1) * 0.9);
    },
    /** O que o outro aparelho contou. `now` é quando o recado chegou. */
    hear(mail: Mail, now: number) {
      if (mail.t === "hello") {
        if (phase !== "wait") return;
        // Alguém caiu e voltou: vale a conta de quem está mais adiante, e o ponto interrompido recomeça.
        if (mail.n > n || (mail.n === n && !first)) {
          [n, score, server] = [mail.n, [mail.score[1], mail.score[0]], mail.server ? 0 : 1];
        }
        [ball, plan, resume, rally] = [null, null, null, 0];
        phase = mail.over && Math.max(...score) >= GOAL ? "over" : "serve";
        if (phase === "serve") onEvent({ kind: "turn", who: server });
        return;
      }
      if (mail.t === "again") {
        if (phase === "over" && mail.n === n) this.restart(false);
        return;
      }
      if (mail.t === "miss") {
        if (phase === "fly" && ball?.from === 0 && ball.n === mail.n) lose(1, "late", mail.at);
        return;
      }
      if (mail.n !== n + 1 || phase === "over" || phase === "wait") return;
      if (phase === "fly") {
        if (ball?.from !== 0) return;
        rally++;
      } else if (mail.touch !== "serve" || server !== 1) return;
      else rally = 0;
      n = mail.n;
      // Um recado atrasado não rouba o tempo de ninguém: quem recebe é quem diz quando a bola chega.
      const long = Math.max(mail.long, now - mail.at + FAST * 0.62);
      [ball, phase, resume] = [{ n, from: 1, at: mail.at, long, lane: mail.lane, touch: mail.touch }, "fly", null];
      onEvent({ kind: "fly", ball, rally });
    },
    /** Outro jogo. Quem perdeu o último saca. */
    restart(tell = true) {
      if (tell) send?.({ t: "again", n });
      [score, phase, ball, plan, resume, rally] = [[0, 0], "serve", null, null, null, 0];
      missed = 0;
      onEvent({ kind: "turn", who: server });
    },
    /** Encontrou alguém: ninguém saca antes de as duas contas baterem. */
    hello() {
      send?.({ t: "hello", n, score: [...score], server, over: phase === "over" });
      [phase, ball, plan, resume, rally] = ["wait", null, null, null, 0];
    },
  };
}

const isNumber = (value: unknown, low: number, high: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
const TOUCHES: readonly unknown[] = ["serve", "soft", "good", "perfect"];
/** Só passa o que faz sentido: o outro aparelho pode ser qualquer um. */
export function readMail(raw: unknown): Mail | null {
  if (typeof raw !== "object" || !raw) return null;
  const mail = raw as Record<string, unknown>;
  if (!isNumber(mail.n, 0, 1e6) || !Number.isInteger(mail.n)) return null;
  const { n } = mail;
  if (mail.t === "again") return { t: "again", n };
  if (mail.t === "hello") {
    const { score, server, over } = mail;
    if (!Array.isArray(score) || score.length !== 2 || !score.every((one) => isNumber(one, 0, GOAL) && Number.isInteger(one)) || (server !== 0 && server !== 1)) return null;
    return { t: "hello", n, score: [score[0], score[1]], server, over: over === true };
  }
  if (!isNumber(mail.at, 0, 1e12)) return null;
  const { at } = mail;
  if (mail.t === "miss") return { t: "miss", n, at };
  if (mail.t !== "hit" || !isNumber(mail.long, 0.3, 4) || !isNumber(mail.lane, -1, 1) || !TOUCHES.includes(mail.touch)) return null;
  return { t: "hit", n, at, long: mail.long, lane: mail.lane, touch: mail.touch as Touch };
}
