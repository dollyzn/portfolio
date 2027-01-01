import { ratioOf, type Figure } from "./atlas.ts";
import { dice, type Place, type Rare } from "./route.ts";

/** Uma coisa na paisagem, em metros: onde está na linha, a que distância dela, e o tamanho. */
export type Thing = { figure: Figure; along: number; away: number; wide: number; tall: number; /** Quanto sobe do chão. */ up: number; luck: number; flip: boolean; /** Anda sozinha, em metros por segundo. */ pace: number };
type Rule = { figures: readonly Figure[]; /** De quantos em quantos metros de viagem aparece uma. */ gap: number; away: readonly [number, number]; tall: readonly [number, number]; /** Em fila, sem sorte: postes e luzes. */ even?: boolean; up?: number; pace?: number };

const TREES: readonly Figure[] = ["tree1", "tree2", "tree3", "tree4"];
const PINES: readonly Figure[] = ["pine1", "pine2", "pine3"];
const HOUSES: readonly Figure[] = ["house1", "house2", "house3"];
const TOWERS: readonly Figure[] = ["tower1", "tower2", "tower3", "tower4", "tower5"];
const POLES: Rule = { figures: ["pole"], gap: 46, away: [8, 8], tall: [7.6, 7.6], even: true };
const RULES: Record<Place, readonly Rule[]> = {
  fields: [POLES, { figures: TREES, gap: 42, away: [40, 190], tall: [7, 13] }, { figures: ["bush"], gap: 24, away: [12, 50], tall: [1.2, 2.6] }, { figures: ["barn", "house1"], gap: 210, away: [70, 180], tall: [6, 9] }, { figures: ["mill"], gap: 190, away: [320, 700], tall: [62, 84] }, { figures: ["cypress"], gap: 120, away: [60, 130], tall: [8, 12] }],
  forest: [{ figures: PINES, gap: 5, away: [16, 42], tall: [11, 19] }, { figures: PINES, gap: 3.4, away: [44, 110], tall: [13, 22] }, { figures: [...TREES, "bush"], gap: 22, away: [10, 22], tall: [2, 6] }],
  village: [POLES, { figures: HOUSES, gap: 19, away: [42, 130], tall: [6, 9] }, { figures: ["church"], gap: 420, away: [110, 150], tall: [24, 28] }, { figures: TREES, gap: 26, away: [30, 120], tall: [6, 11] }, { figures: ["light"], gap: 42, away: [24, 24], tall: [5.4, 5.4], even: true }],
  city: [{ figures: TOWERS, gap: 17, away: [150, 420], tall: [38, 96] }, { figures: TOWERS, gap: 30, away: [70, 140], tall: [16, 34] }, { figures: HOUSES, gap: 26, away: [30, 66], tall: [7, 11] }, { figures: ["light"], gap: 30, away: [17, 17], tall: [6.4, 6.4], even: true }, { figures: ["crane"], gap: 380, away: [180, 330], tall: [70, 92] }],
  coast: [{ figures: ["reeds"], gap: 11, away: [8, 20], tall: [1, 2] }, { figures: ["boat"], gap: 210, away: [180, 520], tall: [9, 15], up: -2 }, { figures: ["cypress", "tree4"], gap: 150, away: [22, 34], tall: [6, 9] }],
  river: [{ figures: ["truss"], gap: 24, away: [6, 6], tall: [7, 7], even: true, up: -1 }, { figures: ["boat"], gap: 90, away: [60, 110], tall: [5, 8], up: -11 }, { figures: TREES, gap: 20, away: [150, 230], tall: [8, 14] }],
  station: [{ figures: ["light"], gap: 17, away: [8.5, 8.5], tall: [4.6, 4.6], even: true }, { figures: ["person1", "person2"], gap: 15, away: [6.2, 7.4], tall: [1.66, 1.84] }, { figures: ["bench"], gap: 34, away: [7.6, 7.6], tall: [0.95, 0.95] }, { figures: ["board"], gap: 58, away: [8, 8], tall: [3.6, 3.6] }, { figures: HOUSES, gap: 24, away: [40, 110], tall: [7, 10] }],
  tunnel: [],
  works: [POLES, { figures: ["chimneys"], gap: 130, away: [120, 300], tall: [36, 58] }, { figures: ["tank"], gap: 76, away: [50, 140], tall: [14, 20] }, { figures: ["crane"], gap: 150, away: [140, 320], tall: [46, 70] }, { figures: ["light"], gap: 36, away: [20, 20], tall: [8, 8], even: true }],
};
const RARES: Record<Rare, readonly Rule[]> = {
  horses: [{ figures: ["horse1", "horse2", "horse1"], gap: 34, away: [16, 26], tall: [2, 2.3] }],
  beam: [{ figures: ["lighthouse"], gap: 900, away: [150, 170], tall: [26, 26], up: -1 }],
  fires: [{ figures: ["fire"], gap: 260, away: [20, 26], tall: [2.6, 3] }],
  train: [{ figures: ["wagon"], gap: 0, away: [5.6, 5.6], tall: [3.7, 3.7], even: true, pace: -34, up: -0.3 }],
};
/** Quantos vagões tem o trem que cruza. */
const WAGONS = 7;
export const MOST = 320;

/** Põe as coisas na beirada de onde elas chegam, e tira as que já ficaram para trás. */
export function createScenery(seed: number) {
  const random = dice(seed * 5 + 1);
  const between = ([low, high]: readonly [number, number]) => low + random() * (high - low);
  const due = new Map<Rule, number>();
  let things: Thing[] = [];
  let met: Rare | null = null;
  const put = (rule: Rule, at: number, reach: number) => {
    const figure = rule.figures[Math.floor(random() * rule.figures.length)];
    const [away, tall] = [between(rule.away), between(rule.tall)];
    const wide = tall * ratioOf(figure);
    things.push({ figure, along: at + reach * away + wide / 2, away, wide, tall, up: rule.up ?? 0, luck: random(), flip: !rule.even && random() < 0.5, pace: rule.pace ?? 0 });
  };
  return {
    get things() {
      return things;
    },
    /** `at` é onde o trem está, e `reach`, quantos metros de lado se vê a cada metro de distância. */
    move(at: number, reach: number, place: Place, rare: Rare | null, seconds: number) {
      for (const thing of things) thing.along += thing.pace * seconds;
      things = things.filter(({ along, away, wide }) => along + wide / 2 > at - reach * away - 1);
      for (const rule of RULES[place]) {
        const next = due.get(rule);
        // Uma regra que volta depois de um tempo começa de novo, sem despejar o atraso.
        if (next === undefined || at - next > rule.gap * 3) {
          due.set(rule, at + rule.gap * (rule.even ? 0 : random()));
          continue;
        }
        for (let spot = next; spot <= at && things.length < MOST; ) {
          put(rule, at, reach);
          spot += rule.gap * (rule.even ? 1 : 0.4 + random() * 1.2);
          due.set(rule, spot);
        }
      }
      if (rare !== met) {
        met = rare;
        if (rare === "train")
          for (let wagon = 0; wagon < WAGONS; wagon++) {
            put(RARES.train[0], at, reach);
            const last = things[things.length - 1];
            last.along += wagon * (last.wide + 0.5) + 40;
          }
        else if (rare) for (const rule of RARES[rare]) for (let count = 0; count < (rare === "horses" ? 4 : 1); count++) {
          put(rule, at, reach);
          things[things.length - 1].along += count * 6;
        }
      }
      things.sort((a, b) => b.away - a.away);
    },
  };
}
