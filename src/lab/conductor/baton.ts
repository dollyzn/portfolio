import { createSteady } from "../window/eye.ts";
import { GROUPS } from "./score.ts";

export type Spot = { x: number; y: number };
export type Hand = Spot & { closed: boolean };
export type Lead = {
  /** De 0 a 1: a altura da mão. */
  force: number;
  /** De 0 a 1 na largura: qual naipe está na frente. Vazio é a orquestra inteira igual. */
  aim: number | null;
  /** Multiplica o andamento. Fica perto de 1. */
  pace: number;
  /** Mão fechada: a nota fica. */
  held: boolean;
  /** As mãos na tela, já espelhadas. A primeira é a que rege. */
  hands: Hand[];
};

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

/**
 * A altura vira intensidade com folga nas pontas: ninguém precisa esticar o braço
 * até a borda, onde a câmera perde a mão. No meio de cada zona a resposta é mais
 * mansa, e tremer não muda nada.
 */
export function forceAt(y: number) {
  const part = clamp((0.8 - y) / 0.58);
  const zone = part * 3;
  const step = Math.floor(Math.min(2.999, zone));
  const inside = zone - step;
  return (step + inside * 0.55 + inside * inside * (3 - 2 * inside) * 0.45) / 3;
}
export const zoneOf = (force: number) => Math.min(2, Math.floor(force * 3));

/** Quanto cada naipe aparece. Nenhum some: o que está fora da mão só recua. */
export function mixOf(aim: number | null): number[] {
  if (aim === null) return GROUPS.map(() => 0.85);
  return GROUPS.map((_, at) => 0.42 + 0.98 * Math.exp(-(((aim - (at + 0.5) / GROUPS.length) / 0.17) ** 2)));
}
export const groupAt = (aim: number) => Math.min(GROUPS.length - 1, Math.max(0, Math.floor(aim * GROUPS.length)));

/** O meio da palma: o pulso e a base dos quatro dedos. Treme menos que qualquer ponta. */
export function palmOf(hand: readonly Spot[]): Spot {
  const base = [0, 5, 9, 13, 17].map((at) => hand[at]);
  return { x: base.reduce((sum, { x }) => sum + x, 0) / 5, y: base.reduce((sum, { y }) => sum + y, 0) / 5 };
}
/** O quanto os dedos estão esticados: perto de 1 é punho, acima de 1,6 é mão aberta. Não depende da distância nem do ângulo. */
export function spanOf(hand: readonly Spot[]) {
  const from = (at: number) => Math.hypot(hand[at].x - hand[0].x, (hand[at].y - hand[0].y) * 0.75);
  const reach = [8, 12, 16, 20].reduce((sum, at) => sum + from(at), 0);
  const base = [5, 9, 13, 17].reduce((sum, at) => sum + from(at), 0);
  return reach / Math.max(1e-6, base);
}

/** O andamento da peça e o quanto o gesto pode mexer nele. */
export const BPM = 78;
const REACH = 0.1;
const DROP = 0.03;

/**
 * Escuta o balanço da mão. Cada descida é um tempo; o intervalo é dobrado ou
 * cortado ao meio até caber perto do andamento da peça, e só o resto conta. Assim
 * qualquer gesto cabe na música, e ela volta sozinha ao normal.
 */
export function createSway() {
  let top = Infinity;
  let bottom = -Infinity;
  let falling = false;
  let beat = -Infinity;
  let pace = 1;
  return {
    feed(y: number, at: number) {
      if (!falling) {
        top = Math.min(top, y);
        if (y - top > DROP) [falling, bottom] = [true, y];
        return;
      }
      bottom = Math.max(bottom, y);
      if (bottom - y < DROP * 0.5) return;
      [falling, top] = [false, y];
      const gap = (at - beat) / 1000;
      beat = at;
      if (gap > 3 || gap < 0.18) return;
      let ratio = 60 / gap / BPM;
      while (ratio > Math.SQRT2) ratio /= 2;
      while (ratio < Math.SQRT1_2) ratio *= 2;
      pace += (clamp(ratio, 1 - REACH, 1 + REACH) - pace) * 0.4;
    },
    rest(seconds: number) {
      pace += (1 - pace) * (1 - Math.exp(-seconds / 4));
      return pace;
    },
  };
}

/** Sem mão por este tempo, em segundos, a música começa a voltar para o meio. */
const PATIENCE = 1.2;
const REST = 0.42;

/** Junta câmera, cursor, toque e teclado em uma regência só. */
export function createBaton() {
  const lead: Lead = { force: REST, aim: null, pace: 1, held: false, hands: [] };
  const sway = createSway();
  let filters = [createSteady(2.4, 7), createSteady(2.4, 7)];
  /** A palma como a câmera viu, já suavizada. A tela persegue esta. */
  let goal: Hand[] = [];
  let seen = 0;
  let last = 0;
  let away = Infinity;
  let closing: number[] = [0, 0];

  const lose = () => {
    goal = [];
    lead.held = false;
    closing = [0, 0];
  };
  return {
    lead,
    /** Leitura da câmera, com a imagem ainda sem espelhar. */
    see(groups: readonly (readonly Spot[])[], at: number) {
      const found = groups.map((hand) => ({ ...palmOf(hand), span: spanOf(hand) })).map((hand) => ({ ...hand, x: 1 - hand.x }));
      const seconds = last ? clamp((at - last) / 1000, 0.001, 0.2) : 0;
      last = at;
      if (!found.length) {
        // Uma leitura vazia no meio do gesto é a câmera, e não a pessoa.
        if (at - seen > 250) lose();
        return;
      }
      if (!goal.length) {
        filters = [createSteady(2.4, 7), createSteady(2.4, 7)];
        found.sort((a, b) => a.y - b.y);
      } else {
        // A mão que rege continua a mesma, esteja de que lado estiver.
        const [first] = goal;
        found.sort((a, b) => Math.hypot(a.x - first.x, a.y - first.y) - Math.hypot(b.x - first.x, b.y - first.y));
      }
      seen = at;
      away = 0;
      const main = found[0];
      goal = found.slice(0, 2).map((hand, which) => {
        // Para fechar e para abrir valem limites diferentes, por duas leituras seguidas: assim ele não pisca.
        const was = goal[which]?.closed ?? false;
        const change = was ? hand.span > 1.5 : hand.span < 1.22;
        closing[which] = change ? closing[which] + 1 : 0;
        const closed = closing[which] >= 2 ? !was : was;
        if (closed !== was) closing[which] = 0;
        return which === 0 ? { x: filters[0](hand.x, seconds), y: filters[1](hand.y, seconds), closed } : { x: hand.x, y: hand.y, closed };
      });
      sway.feed(main.y, at);
      lead.held = goal.some(({ closed }) => closed);
    },
    /** Cursor ou dedo, de 0 a 1 na tela. */
    point(x: number, y: number, at: number) {
      goal = [{ x, y, closed: lead.held }];
      away = 0;
      seen = at;
      sway.feed(y, at);
    },
    hold(held: boolean) {
      lead.held = held;
      if (goal[0]) goal[0].closed = held;
    },
    /** Setas: mexem na mão como se ela estivesse na tela. */
    nudge(dx: number, dy: number, at: number) {
      const { x, y } = goal[0] ?? { x: lead.aim ?? 0.5, y: 0.5 };
      goal = [{ x: clamp(x + dx, 0.06, 0.94), y: clamp(y + dy, 0.16, 0.84), closed: lead.held }];
      away = 0;
      seen = at;
    },
    leave: lose,
    /** A cada quadro. */
    tick(seconds: number) {
      if (goal.length) {
        away = 0;
        // A câmera dá 30 leituras por segundo, e a tela, 60 ou mais: aqui o passo entre elas é preenchido.
        const pull = 1 - Math.exp(-seconds / 0.03);
        lead.hands = goal.map((hand, which) => {
          const now = lead.hands[which] ?? hand;
          return { x: now.x + (hand.x - now.x) * pull, y: now.y + (hand.y - now.y) * pull, closed: hand.closed };
        });
        const [main] = lead.hands;
        lead.force = forceAt(main.y);
        lead.aim = clamp(main.x, 0, 1);
      } else {
        away += seconds;
        lead.hands = [];
        if (away > PATIENCE) {
          const pull = 1 - Math.exp(-(seconds / 2.2));
          lead.force += (REST - lead.force) * pull;
          // Afrouxa o foco indo para o meio e, ali perto, abre para todos.
          if (lead.aim !== null) {
            lead.aim += (0.5 - lead.aim) * pull;
            if (Math.abs(lead.aim - 0.5) < 0.02) lead.aim = null;
          }
        }
      }
      lead.pace = sway.rest(seconds);
      return lead;
    },
  };
}
export type Baton = ReturnType<typeof createBaton>;

export const LESSONS = ["raise", "aside", "hold"] as const;
export type Lesson = (typeof LESSONS)[number];
/** Por mais que a pessoa demore, a entrada não passa disto em cada passo, em segundos. */
const TURN = 4.5;

/** A entrada guiada: três gestos. Cada um passa quando a pessoa faz, ou sozinho depois de um tempo. */
export function createGuide() {
  let at = 0;
  let spent = 0;
  let low = 1;
  let high = 0;
  let near = 1;
  let far = 0;
  let pressed = false;
  let done = false;
  return {
    /** Devolve o passo da vez, ou vazio quando acabou. */
    tick(lead: Lead, seconds: number): Lesson | null {
      if (at >= LESSONS.length) return null;
      spent += seconds;
      if (lead.hands.length) {
        [low, high] = [Math.min(low, lead.force), Math.max(high, lead.force)];
        [near, far] = [Math.min(near, lead.aim ?? 0.5), Math.max(far, lead.aim ?? 0.5)];
      }
      if (lead.held) pressed = true;
      done ||= at === 0 ? high - low > 0.4 : at === 1 ? far - near > 0.35 : pressed && !lead.held;
      // Quem acertou na hora ainda vê a frase por um instante.
      if ((done && spent > 1.4) || spent > TURN) {
        at++;
        [spent, low, high, near, far, pressed, done] = [0, 1, 0, 1, 0, false, false];
      }
      return LESSONS[at] ?? null;
    },
    skip: () => void (at = LESSONS.length),
  };
}
