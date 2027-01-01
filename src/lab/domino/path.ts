/** O caminho, as peças, a melodia e a queda. Só contas: o desenho e o som leem daqui. */
export type Spot = { x: number; z: number };
export type Tile = Spot & {
  /** Para onde o caminho segue, em radianos. */
  turn: number;
  /** De quantas semicolcheias é a pausa desde a peça de antes. */
  gap: number;
  /** O degrau da escala. */
  degree: number;
  /** De qual traço ela é. */
  chain: number;
  /** A que altura está, em cima de uma ponte. Sem isto, na mesa. */
  high?: number;
  /** Passa outra fila por baixo. */
  open?: boolean;
};
/** Altura, largura e espessura de uma peça. */
export const SIZE = { tall: 1, wide: 0.5, thick: 0.15 };
/** A distância entre peças para uma, duas ou três semicolcheias. Desenho lento junta, e rápido separa. */
export const GAPS = [0.34, 0.54, 0.76] as const;
/** A velocidade do dedo, em peças de altura por segundo, que muda de uma para outra. */
const FAST = [6.5, 15] as const;
export const MOST = 170;

/** Ré maior de cinco notas, por três oitavas: nada soa errado. */
const SCALE = [0, 2, 4, 7, 9];
export const DEGREES = 15;
export const noteOf = (degree: number) => 62 + 12 * Math.floor(degree / 5) + SCALE[degree % 5];
/** O acorde embaixo, um a cada dezesseis semicolcheias: ré, si menor, sol e lá. */
export const FLOOR = [
  [38, 57],
  [35, 54],
  [43, 59],
  [45, 52],
] as const;
/** Em linha reta a melodia balança em volta da nota, em vez de repetir. */
const SWAY = [0, 2, 1, 3, 2, 4, 1, 2];

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const fold = (value: number) => {
  const lap = (DEGREES - 1) * 2;
  const spot = ((value % lap) + lap) % lap;
  return spot < DEGREES ? spot : lap - spot;
};

/** Põe peças ao longo do dedo. Cada traço é um destes. */
export function createTrail(chain: number, from: Spot, room: number) {
  const tiles: Tile[] = [];
  let last = { ...from };
  let hand = { ...from };
  let heading: number | null = null;
  /** Quanto o caminho já virou, somado. É isso que sobe e desce a melodia. */
  let turned = 0;
  let pace = 8;
  const put = (spot: Spot, turn: number, gap: number) => {
    turned += heading === null ? 0 : wrap(turn - heading);
    heading = turn;
    const base = 5 + (turned / Math.PI) * 5;
    tiles.push({ ...spot, turn, gap, degree: fold(Math.round(base + SWAY[tiles.length % SWAY.length] * 0.8)), chain });
  };
  return {
    tiles,
    /** O dedo chegou aqui, `seconds` depois da última vez. Devolve quantas peças nasceram. */
    move(to: Spot, seconds: number) {
      const before = tiles.length;
      const far = Math.hypot(to.x - hand.x, to.z - hand.z);
      hand = { ...to };
      // Parado não é lento: sem caminho novo, a velocidade não conta.
      if (far > 0.005) pace += (Math.min(40, far / Math.max(0.0005, seconds)) - pace) * Math.min(1, 0.06 + far * 0.5);
      const gap = pace < FAST[0] ? 0 : pace < FAST[1] ? 1 : 2;
      let wide = 0;
      for (;;) {
        const left = Math.hypot(to.x - last.x, to.z - last.z);
        if (left < GAPS[gap] || tiles.length >= room) break;
        // Em curva fechada demais, as peças se atravessariam do lado de dentro: a fila faz a volta mais aberta.
        const aim = Math.atan2(to.z - last.z, to.x - last.x);
        const most = 2 * Math.atan((GAPS[gap] - SIZE.thick - 0.03) / SIZE.wide);
        const bend = heading === null ? 0 : wrap(aim - heading);
        const turn = heading === null ? aim : heading + Math.max(-most, Math.min(most, bend));
        // O dedo está dentro da volta: a fila espera ele se afastar, em vez de girar em torno dele.
        if (Math.abs(bend) > most && (left < GAPS[gap] / Math.sin(most / 2) || ++wide > 2)) break;
        const spot = { x: last.x + Math.cos(turn) * GAPS[gap], z: last.z + Math.sin(turn) * GAPS[gap] };
        if (!tiles.length) put({ ...last }, turn, 1);
        if (tiles.length < room) put(spot, turn, gap + 1);
        last = spot;
      }
      return tiles.length - before;
    },
  };
}

export type Fall = { tile: number; /** Em semicolcheias desde o toque. */ at: number; /** Para a frente do caminho, 1, ou para trás. */ way: 1 | -1 };

/**
 * A ordem em que tudo cai a partir de uma peça. A queda corre para os dois lados do
 * traço, pula para outro que estiver ao alcance e, quando um caminho acaba, o próximo
 * traço de pé começa no tempo forte: um toque derruba a mesa inteira.
 */
export function topple(tiles: readonly Tile[], first: number): Fall[] {
  const down = new Map<number, Fall>();
  const jobs: Fall[] = [];
  const hit = (tile: number, at: number, way: 1 | -1) => {
    const known = down.get(tile);
    if (!tiles[tile] || (known && known.at <= at)) return;
    down.set(tile, { tile, at, way });
    jobs.push(down.get(tile)!);
  };
  const run = () => {
    while (jobs.length) {
      jobs.sort((a, b) => b.at - a.at);
      const fall = jobs.pop()!;
      if (down.get(fall.tile) !== fall) continue;
      const { tile, at, way } = fall;
      const here = tiles[tile];
      const next = tiles[tile + way];
      if (next?.chain === here.chain) hit(tile + way, at + (way > 0 ? next.gap : here.gap), way);
      // Quem está na frente, mesmo de outro traço, leva a pancada.
      const [dx, dz] = [Math.cos(here.turn) * way, Math.sin(here.turn) * way];
      tiles.forEach((other, index) => {
        // De um andar para o outro ninguém se alcança.
        if (index === tile || Math.abs((other.high ?? 0) - (here.high ?? 0)) > SIZE.tall * 0.7 || (other.chain === here.chain && Math.abs(index - tile) < 4)) return;
        const [ox, oz] = [other.x - here.x, other.z - here.z];
        const ahead = ox * dx + oz * dz;
        if (ahead <= 0.05 || ahead > SIZE.tall * 0.85 || Math.abs(ox * dz - oz * dx) > SIZE.wide * 0.8) return;
        hit(index, at + (ahead < 0.45 ? 1 : 2), Math.cos(other.turn) * dx + Math.sin(other.turn) * dz >= 0 ? 1 : -1);
      });
    }
  };
  hit(first, 0, 1);
  // No meio do traço, a pancada abre para os dois lados.
  if (tiles[first - 1]?.chain === tiles[first]?.chain) hit(first - 1, tiles[first].gap, -1);
  run();
  for (let index = 0; index < tiles.length; index++) {
    if (down.has(index)) continue;
    const end = Math.max(...[...down.values()].map(({ at }) => at));
    hit(index, Math.ceil((end + 2) / 4) * 4, 1);
    run();
  }
  return [...down.values()].sort((a, b) => a.at - b.at);
}

/**
 * Até onde a peça deita, em radianos, com a seguinte a `away` de distância e inclinada em `lean`: a quina dela
 * encosta nas costas da outra. Na escada, `up` é quanto a seguinte está acima, ou abaixo se for negativo.
 */
export function leanOn(away: number, lean: number, up = 0) {
  const rest = lean + Math.asin(Math.min(1, Math.max(-1, (away * Math.cos(lean) - up * Math.sin(lean) - SIZE.thick) / SIZE.tall)));
  if (!up) return rest;
  // Subindo, a quina do degrau segura a peça. Descendo, ela passa um pouco da horizontal.
  return up > 0 ? Math.max(0.05, Math.min(rest, Math.atan2(Math.max(0.05, away / 2 - SIZE.thick / 2), up))) : Math.min(rest, Math.PI / 2 + Math.min(0.5, -up * 0.9));
}
/** A folga de verdade entre duas peças: na curva, o lado de dentro fica mais perto. */
export const roomOf = (one: Tile, two: Tile) => Math.max(SIZE.thick + 0.02, Math.hypot(two.x - one.x, two.z - one.z) - (SIZE.wide / 2) * Math.abs(Math.sin(two.turn - one.turn)));

/** Um caminho pronto, para começar e para quem não desenha. Cabe em `wide` por `deep`. */
export function readyPath(kind: number, wide: number, deep: number): Tile[] {
  const [a, b] = [wide / 2, deep / 2];
  const petals = Math.min(wide, deep) > 8 ? 5 : 3;
  const shapes: ((part: number) => Spot)[] = [
    // Um S deitado.
    (part) => ({ x: (part * 2 - 1) * a, z: Math.sin(part * Math.PI * 2) * b }),
    // Um caracol, de fora para dentro.
    (part) => ({ x: Math.cos(part * 13) * a * (1 - part * 0.72), z: Math.sin(part * 13) * b * (1 - part * 0.72) }),
    // Um coração, a partir da ponta.
    (part) => {
      const at = Math.PI * (1.04 + part * 1.8);
      return { x: Math.sin(at) ** 3 * Math.min(a, b * 1.5), z: (-(13 * Math.cos(at) - 5 * Math.cos(2 * at) - 2 * Math.cos(3 * at) - Math.cos(4 * at)) / 14.5 - 0.17) * b };
    },
    // Uma flor: cinco pétalas, ou três em mesa estreita.
    (part) => ({ x: Math.cos(part * 6.15) * a * (0.62 + 0.38 * Math.cos(part * 6.15 * petals)), z: Math.sin(part * 6.15) * b * (0.62 + 0.38 * Math.cos(part * 6.15 * petals)) }),
    // Serra que se acalma, com tantos dentes quantos cabem lado a lado.
    (part) => ({ x: (part * 2 - 1) * a, z: Math.sin(part * Math.min(25, wide * 1.55)) * b * (1 - part) }),
  ];
  const shape = shapes[((kind % shapes.length) + shapes.length) % shapes.length];
  const trail = createTrail(0, shape(0), MOST);
  const steps = 600;
  for (let step = 1; step <= steps; step++) {
    const part = step / steps;
    // O passo muda no caminho: é o que dá ritmo à frase pronta.
    const brisk = Math.sin(part * 9 + kind * 2) > 0.45 ? 9 : 4;
    const [from, to] = [shape((step - 1) / steps), shape(part)];
    trail.move(to, Math.hypot(to.x - from.x, to.z - from.z) / brisk);
  }
  return trail.tiles;
}
