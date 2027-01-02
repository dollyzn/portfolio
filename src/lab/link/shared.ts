import { createClock } from "./post.ts";

/** O quanto o relógio comum pode ser corrigido por segundo, em ms. A música estica tão pouco que ninguém ouve. */
const SLEW = 4;
/** Errado por mais do que isto, em ms, não há o que disfarçar: acerta de uma vez. */
const JUMP = 120;
/** Por quanto tempo uma boa medida vale, em ms. Os relógios dos aparelhos quase não se afastam nesse prazo. */
const KEEP = 24_000;
/** Um vizinho calado por este tempo, em ms, não serve mais de referência. */
const QUIET = 6000;

/**
 * Um relógio só para vários aparelhos, sem nenhum relógio de fora. Quem está na roda há
 * mais tempo dá a hora, e os outros seguem. Todos contam a hora comum, e não a deles:
 * quando o mais antigo sai, o próximo já estava certo e assume sem nenhum pulo.
 */
export function createShared() {
  let offset = 0;
  let settled = false;
  let last: number | null = null;
  const near = new Map<string, { clock: ReturnType<typeof createClock>; offset: number; at: number }>();
  const of = (id: string) => near.get(id) ?? near.set(id, { clock: createClock(KEEP), offset: 0, at: -Infinity }).get(id)!;
  return {
    /** A hora comum, em ms, para uma hora deste aparelho. */
    at: (local: number) => local + offset,
    /** A hora deste aparelho para uma hora comum. */
    back: (common: number) => common - offset,
    /** Já dá para tocar junto. */
    get settled() {
      return settled;
    },
    /** Quanto somar à hora deste aparelho para ter a comum. Vai junto em cada resposta. */
    get offset() {
      return offset;
    },
    /**
     * Uma ida e volta com um vizinho. Ele manda a hora crua dele e, à parte, a correção:
     * assim as medidas antigas continuam valendo mesmo enquanto ele próprio se acerta.
     */
    hear(id: string, sent: number, theirs: number, offset: number, local: number) {
      const one = of(id);
      one.clock.feed(sent, theirs, local);
      Object.assign(one, { offset, at: local });
    },
    forget: (id: string) => void near.delete(id),
    /** Ida e volta até um vizinho, em ms. */
    round: (id: string) => near.get(id)?.clock.round ?? null,
    /** `elders` é quem está há mais tempo do que eu, do mais antigo ao mais novo. Chamar algumas vezes por segundo. */
    steer(elders: readonly string[], local: number) {
      const passed = last === null ? 0 : Math.min(1, (local - last) / 1000);
      last = local;
      if (!elders.length) return void (settled = true);
      const guide = elders.map((id) => near.get(id)).find((one) => one?.clock.ready && local - one.at < QUIET);
      if (!guide) return;
      const error = guide.clock.gap + guide.offset - offset;
      if (!settled || Math.abs(error) > JUMP) offset += error;
      else offset += Math.sign(error) * Math.min(Math.abs(error), SLEW * passed);
      settled = true;
    },
    /** Sai da roda: a próxima começa do zero. */
    reset() {
      [offset, settled, last] = [0, false, null];
      near.clear();
    },
  };
}
export type Shared = ReturnType<typeof createShared>;
