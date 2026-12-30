/** Cada dia ocupa 3 por 3 blocos. */
export const SIZE = 3;
const DAY = 86_400_000;

export type Kind = "sand" | "dirt" | "grass" | "stone" | "snow" | "bark" | "leaves" | "planks" | "brick" | "obsidian" | "white" | "red" | "roof" | "metal" | "lamp" | "window";
/** `wait` é quanto o bloco demora para subir depois que o dia chega, em segundos. */
export type Block = { kind: Kind; day: number; x: number; y: number; z: number; w: number; h: number; d: number; wait: number; /** Some debaixo dos vizinhos quando a ilha está completa. */ buried?: boolean };
export type Work = "lighthouse" | "portal" | "house" | "windmill" | "beacon" | "flag";
const WORKS = ["lighthouse", "portal", "house", "windmill", "beacon"] as const satisfies Work[];
/** Uma construção no lugar: `y` é o chão, `turn` são quartos de volta para a frente olhar para fora da ilha. */
export type Site = { day: number; work: Work; x: number; y: number; z: number; turn: number };
export type Spot = { day: number; x: number; y: number; z: number };

export const MILESTONES = [
  { id: "chatwoot", date: "2026-03-19", work: "lighthouse" },
  { id: "site", date: "2026-09-09", work: "portal" },
  { id: "recibo", date: "2026-09-14", work: "house" },
  { id: "menu", date: "2026-11-06", work: "windmill" },
] as const satisfies { id: string; date: string; work: Work }[];
/** `value` é o número que entra no nome: os dias da sequência ou a contagem redonda. */
export type Mark = { id: (typeof MILESTONES)[number]["id"] | "busiest" | "streak" | "round" | "month" | "first"; day: number; work: Work; value: number };

export const dateOf = (start: string, day: number) => new Date(Date.parse(start) + day * DAY);

/** Os dias da maior sequência com código. Em empate, a mais recente. */
export function longestRun(counts: number[]) {
  let best: number[] = [];
  let run: number[] = [];
  counts.forEach((count, day) => {
    run = count ? [...run, day] : [];
    if (run.length >= Math.max(1, best.length)) best = run;
  });
  return best;
}

/** Dia vazio passa rápido; dia cheio, devagar, para dar tempo de ver subir. Em milissegundos. */
export const PACE = { empty: 13, full: 72 };
/** Em que ponto do filme, de 0 a 1, cada dia está. */
export function sharesOf(counts: number[]) {
  let sum = 0;
  const ends = counts.map((count) => (sum += count ? PACE.full : PACE.empty));
  return ends.map((end) => end / sum);
}

/** Quantas construções a ilha tenta ter sempre. */
const ENOUGH = 5;
const ROUND = [10_000, 5_000, 2_500, 1_000, 500, 250, 100, 50];
/** Sequência menor que isto não é marco. */
export const RUN = 3;

/** Marcos que saem dos próprios números. Cada um traz os dias em que pode ficar, do melhor para o pior. */
function discover(start: string, counts: number[]): { id: Mark["id"]; work: Work; value: number; days: number[] }[] {
  const active = counts.flatMap((count, day) => (count ? [day] : []));
  const streak = longestRun(counts);
  let sum = 0;
  const sums = counts.map((count) => (sum += count));
  const month = (day: number) => dateOf(start, day).toISOString().slice(0, 7);
  const months = new Map<string, number>();
  for (const day of active) months.set(month(day), (months.get(month(day)) ?? 0) + counts[day]);
  const full = [...months].sort((a, b) => b[1] - a[1])[0]?.[0];
  const [round, ...others] = ROUND.filter((goal) => goal <= sum).map((goal) => ({ id: "round" as const, work: "house" as const, value: goal, days: [sums.findIndex((total) => total >= goal)] }));
  return [
    ...(streak.length >= RUN ? [{ id: "streak" as const, work: "lighthouse" as const, value: streak.length, days: streak.toReversed() }] : []),
    ...(round ? [round] : []),
    { id: "month", work: "windmill", value: 0, days: active.filter((day) => month(day) === full).sort((a, b) => counts[b] - counts[a]) },
    { id: "first", work: "portal", value: 0, days: active.slice(0, 1) },
    // De reserva, para quando um dos de cima não couber.
    ...others,
  ];
}

/**
 * O que aconteceu no ano, em ordem. Os marcos com data somem quando saem da janela, e os
 * descobertos nos números entram no lugar deles: ninguém precisa cuidar desta lista.
 */
export function marksOf(start: string, counts: number[]): Mark[] {
  const marks: Mark[] = MILESTONES.map(({ id, date, work }) => ({ id, work, value: 0, day: Math.round((Date.parse(date) - Date.parse(start)) / DAY) })).filter(({ day }) => day >= 0 && day < counts.length);
  const most = Math.max(...counts);
  const busiest = counts.lastIndexOf(most);
  if (most > 0 && !marks.some(({ day }) => day === busiest)) marks.push({ id: "busiest", day: busiest, work: "beacon", value: 0 });

  const cells = spiral(counts.length);
  // Vizinha de outra construção, ela não caberia.
  const free = (day: number) => marks.every((mark) => Math.max(Math.abs(cells[day][0] - cells[mark.day][0]), Math.abs(cells[day][1] - cells[mark.day][1])) > 1);
  for (const { id, work, value, days } of discover(start, counts)) {
    if (marks.length >= ENOUGH) break;
    const day = days.find(free);
    if (day === undefined) continue;
    const spare = [work, ...WORKS].find((one) => marks.every((mark) => mark.work !== one)) ?? work;
    marks.push({ id, day, value, work: spare });
  }
  return marks.sort((a, b) => a.day - b.day);
}

/** Hoje fica no centro, e os dias se afastam em espiral. */
export function spiral(length: number) {
  const cells: [number, number][] = [];
  let [x, z, dx, dz, leg, left, turns] = [0, 0, 1, 0, 1, 1, 0];
  for (let step = 0; step < length; step++) {
    cells.push([x, z]);
    x += dx;
    z += dz;
    if (--left) continue;
    [dx, dz] = [-dz, dx];
    if (++turns % 2 === 0) leg++;
    left = leg;
  }
  return cells.reverse();
}

/** Sorteio que dá sempre o mesmo resultado para o mesmo lugar. */
export const chance = (a: number, b: number, salt = 0) => {
  const wave = Math.sin(a * 127.1 + b * 311.7 + salt * 74.7) * 43758.5453;
  return wave - Math.floor(wave);
};

const tall = (count: number) => (count ? 1.1 + 1.5 * Math.sqrt(count) : 0);
/** Até onde a construção ocupa o chão, a partir do bloco do meio, na largura e no fundo. */
const REACH: Record<Work, [number, number]> = { lighthouse: [1, 1], portal: [2, 1], house: [2, 2], windmill: [1, 1], beacon: [1, 1], flag: [0, 0] };
/** Nenhuma construção fica com o pé na água. */
const FLOOR = 3;
const BED = -2;

type Piece = [kind: Kind, x: number, y: number, z: number, w?: number, h?: number, d?: number];

/** As peças de cada construção: `y` 0 é o chão e a frente é o lado do z positivo. */
function pieces(work: Work): Piece[] {
  const list: Piece[] = [];
  const fill = (kind: Kind, [x0, x1]: number[], [y0, y1]: number[], [z0, z1]: number[], skip?: (x: number, y: number, z: number) => boolean) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (!skip?.(x, y, z)) list.push([kind, x, y, z]);
  };
  const inside = (x: number, _y: number, z: number) => !x && !z;
  if (work === "lighthouse") {
    for (let y = 1; y <= 8; y++) fill(Math.ceil(y / 2) % 2 ? "white" : "red", [-1, 1], [y, y], [-1, 1], (x, _y, z) => (!x && !z) || (y > 4 && x !== 0 && z !== 0));
    // A base é quadrada e o alto é em cruz: os cantos levam um filete, para a torre afinar aos poucos.
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (let y = 5; y <= 8; y++) list.push([Math.ceil(y / 2) % 2 ? "white" : "red", x * 0.72, y, z * 0.72, 0.5, 1, 0.5]);
    list.push(["bark", 0, 1.5, 1.02, 0.8, 2, 1], ["window", 0, 6, 1.03, 0.4, 0.8, 1]);
    list.push(["metal", 0, 8.65, 0, 3.2, 0.3, 3.2], ["lamp", 0, 9.4, 0, 1.2, 1.2, 1.2]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) list.push(["metal", x * 1.2, 9.4, z * 1.2, 0.18, 1.3, 0.18]);
    list.push(["red", 0, 10.25, 0, 3, 0.5, 3], ["red", 0, 10.75, 0, 1.8, 0.5, 1.8], ["metal", 0, 11.4, 0, 0.2, 0.9, 0.2]);
  } else if (work === "portal") {
    fill("brick", [-2, 2], [1, 1], [-1, 1]);
    fill("obsidian", [-2, 2], [2, 7], [0, 0], (x, y) => Math.abs(x) < 2 && y > 2 && y < 7);
    list.push(["brick", -2, 1.75, 1, 1, 0.5, 1], ["brick", 2, 1.75, -1, 1, 0.5, 1], ["brick", 0, 0.75, 1.75, 3, 0.5, 0.5]);
    for (const x of [-2, 2]) list.push(["obsidian", x, 2, x / 2, 1, 1, 1], ["lamp", x, 2.75, x / 2, 0.45, 0.45, 0.45]);
  } else if (work === "house") {
    fill("bark", [-2, 2], [1, 3], [-2, 2], (x, _y, z) => Math.abs(x) < 2 || Math.abs(z) < 2);
    fill("planks", [-2, 2], [1, 3], [-2, 2], (x, y, z) => {
      const wall = Math.abs(x) === 2 !== (Math.abs(z) === 2);
      const door = z === 2 && x === 0 && y < 3;
      const pane = y === 2 && ((Math.abs(x) === 2 && z === 0) || (z === -2 && x === 0));
      return !wall || door || pane;
    });
    list.push(["bark", 0, 1.5, 1.8, 1, 2, 0.4], ["window", 2, 2, 0], ["window", -2, 2, 0], ["window", 0, 2, -2]);
    for (const x of [-1.35, 1.35]) list.push(["window", x, 2.1, 2.12, 0.7, 0.8, 0.9]);
    // Telhado de duas águas, com beiral de meio bloco.
    for (let step = 0; step < 4; step++) for (const side of step === 3 ? [0] : [-1, 1]) list.push(["roof", 0, 4 + step * 0.75, side * (2.6 - step * 0.85), 6, 0.8, step === 3 ? 1 : 1.1]);
    for (const x of [-2, 2]) list.push(["planks", x, 4.3, 0, 0.9, 1.4, 3], ["planks", x, 5.2, 0, 0.9, 1, 1.4]);
    list.push(["brick", 1, 6.4, -1, 0.9, 2.6, 0.9], ["lamp", 0, 3.35, 2.7, 0.35, 0.4, 0.35], ["brick", 0, 0.6, 3, 1.6, 0.3, 1]);
  } else if (work === "windmill") {
    fill("brick", [-1, 1], [1, 2], [-1, 1], inside);
    fill("white", [-1, 1], [3, 6], [-1, 1], inside);
    for (const x of [-1, 1]) for (const z of [-1, 1]) list.push(["bark", x * 1.02, 4.5, z * 1.02, 1, 4, 1]);
    list.push(["bark", 0, 1.5, 1.02, 0.8, 2, 1], ["window", 0, 4, 1.03, 0.6, 0.8, 1], ["window", 1.03, 4, 0, 1, 0.8, 0.6], ["window", -1.03, 4, 0, 1, 0.8, 0.6]);
    list.push(["roof", 0, 6.85, 0, 3.8, 0.7, 3.8], ["roof", 0, 7.5, 0, 2.6, 0.7, 2.6], ["roof", 0, 8.1, 0, 1.4, 0.7, 1.4]);
  } else if (work === "beacon") {
    fill("metal", [-1, 1], [1, 1], [-1, 1]);
    list.push(["obsidian", 0, 1.9, 0, 1.4, 0.8, 1.4], ["lamp", 0, 2.7, 0, 0.9, 0.9, 0.9]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) list.push(["metal", x, 1.75, z, 0.5, 0.5, 0.5]);
  } else {
    list.push(["bark", 0, 2.5, 0, 0.2, 5, 0.2]);
  }
  return list;
}

/** Um quarto de volta por vez, para os blocos continuarem alinhados. */
export const rotate = (x: number, z: number, turn: number): [number, number] => ([[x, z], [z, -x], [-x, -z], [-z, x]] as [number, number][])[turn];

/** A ilha inteira, pronta: o tempo só faz cada bloco subir. */
export function planIsland(counts: number[], marks: Mark[]) {
  const cells = spiral(counts.length);
  const dayAt = new Map(cells.map(([x, z], day) => [`${x},${z}`, day]));
  const countAt = (x: number, z: number) => counts[dayAt.get(`${x},${z}`) ?? -1] ?? 0;

  /** Cada bloquinho mistura a altura do dia com a dos vizinhos: vira morro, e não torre. */
  const height = (day: number, i: number, j: number) => {
    const [x, z] = cells[day];
    let sum = 0;
    let weight = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const near = 1 / (1 + Math.hypot(a * SIZE - i, b * SIZE - j));
      sum += tall(countAt(x + a, z + b)) * near;
      weight += near;
    }
    return Math.max(1, Math.round(tall(counts[day]) * 0.62 + (sum / weight) * 0.55 + (chance(x * 3 + i, z * 3 + j) - 0.5) * 1.3));
  };

  type Column = { day: number; top: number; built?: boolean };
  const ground = new Map<string, Column>();
  for (let day = 0; day < counts.length; day++) {
    if (!counts[day]) continue;
    const [x, z] = cells[day];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) ground.set(`${x * SIZE + i},${z * SIZE + j}`, { day, top: height(day, i, j) });
  }

  // As mais novas escolhem primeiro. Quem não couber vira bandeira.
  const sites: Site[] = [];
  for (const mark of marks.toReversed()) {
    const [x, z] = cells[mark.day].map((cell) => cell * SIZE);
    const turn = Math.abs(z) >= Math.abs(x) ? (z >= 0 ? 0 : 2) : x > 0 ? 1 : 3;
    const spread = (work: Work, extra = 0) => {
      const [wide, deep] = REACH[work];
      const [rx, rz] = turn % 2 ? [deep, wide] : [wide, deep];
      const spots: [number, number][] = [];
      for (let i = -rx - extra; i <= rx + extra; i++) for (let j = -rz - extra; j <= rz + extra; j++) spots.push([x + i, z + j]);
      return spots;
    };
    const work = spread(mark.work, 1).some(([i, j]) => ground.get(`${i},${j}`)?.built) ? "flag" : mark.work;
    // O farol fica no alto do dia dele; os outros, no nível do terreno em volta.
    const y = Math.max(FLOOR, ground.get(`${x},${z}`)?.top ?? 0);
    for (const [i, j] of spread(work)) {
      const own = ground.get(`${i},${j}`);
      // O chão nunca sobe depois do que está em cima dele.
      ground.set(`${i},${j}`, { day: Math.min(own?.day ?? mark.day, mark.day), top: y, built: true });
    }
    sites.push({ day: mark.day, work, x, y, z, turn });
  }

  const blocks: Block[] = [];
  const put = (kind: Kind, day: number, x: number, y: number, z: number, wait = 0, w = 1, h = 1, d = 1) => blocks.push({ kind, day, x, y, z, w, h, d, wait });
  for (const [key, { day, top }] of ground) {
    const [x, z] = key.split(",").map(Number);
    const rough = chance(x, z) * 2;
    for (let y = BED; y <= top; y++) {
      const surface = y === top;
      const kind = top <= 2 ? "sand" : y > 13 || (surface && top > 11 + rough) ? "snow" : surface && top <= 8 + rough ? "grass" : y > 5 || (top > 9 && y > 2) ? "stone" : "dirt";
      const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => ground.get(`${x + i},${z + j}`));
      const buried = !surface && around.every((next) => next && next.top >= y);
      // Cercado por dias que já tinham chegado: este bloco ninguém nunca vê.
      if (buried && around.every((next) => next!.day <= day)) continue;
      put(kind, day, x, y, z, (y - BED) * 0.018);
      blocks.at(-1)!.buried = buried;
    }
  }

  for (const { work, day, x, y, z, turn } of sites) {
    for (const [kind, px, py, pz, w = 1, h = 1, d = 1] of pieces(work)) {
      const [rx, rz] = rotate(px, pz, turn);
      put(kind, day, x + rx, y + py, z + rz, 0.45 + py * 0.07, turn % 2 ? d : w, h, turn % 2 ? w : d);
    }
  }

  const close = (x: number, z: number, gap: number) => sites.some((site) => Math.max(Math.abs(site.x - x), Math.abs(site.z - z)) < gap);
  const lanterns: Spot[] = [];
  const sheep: Spot[] = [];
  for (let day = 0; day < counts.length; day++) {
    const [cx, cz] = cells[day];
    const center = ground.get(`${cx * SIZE},${cz * SIZE}`);
    if (!counts[day] || !center || center.top < 3 || center.top > 8) continue;
    const x = cx * SIZE + (chance(cx, cz, 1) > 0.5 ? 1 : -1);
    const z = cz * SIZE + (chance(cx, cz, 2) > 0.5 ? 1 : -1);
    const top = ground.get(`${x},${z}`)!.top;
    const luck = chance(cx, cz, 5);
    if (close(x, z, 5)) continue;
    if (luck < 0.3) {
      for (let y = 1; y <= 3; y++) put("bark", day, x, top + y, z, 0.5 + y * 0.05, 0.5, 1, 0.5);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let y = 3; y <= 4; y++) if (y === 3 || !a || !b) put("leaves", day, x + a, top + y, z + b, 0.6 + y * 0.05);
      put("leaves", day, x, top + 5, z, 0.85);
    } else if (luck < 0.48) {
      put("bark", day, x, top + 1, z, 0.5, 0.25, 1, 0.25);
      put("lamp", day, x, top + 1.7, z, 0.6, 0.42, 0.42, 0.42);
      lanterns.push({ day, x, y: top + 1.7, z });
    } else if (luck > 0.8 && sheep.length < 5) {
      sheep.push({ day, x: cx * SIZE, y: center.top + 0.5, z: cz * SIZE });
    }
  }

  /** O topo de cada dia, para a câmera e para o balão. Dia sem nada fica no nível do mar. */
  const tops = counts.map((_, day) => ground.get(`${cells[day][0] * SIZE},${cells[day][1] * SIZE}`)?.top ?? 0);
  return { cells, dayAt, blocks, sites, lanterns, sheep, tops };
}

export type Plan = ReturnType<typeof planIsland>;
