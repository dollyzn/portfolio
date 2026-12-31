/**
 * Um líquido em duas dimensões. As partículas carregam a matéria e o giro dela
 * (método APIC), e uma grade faz três contas: a pressão, que impede o líquido de se
 * comprimir e trata a superfície como uma linha entre as células, e não como degraus;
 * a viscosidade; e a arrumação das partículas, que mantém o volume sempre igual.
 * A altura do recipiente é 1 e `y` cresce para baixo, como na tela.
 */
export type Nature = {
  /** Alturas por segundo ao quadrado. */
  gravity: number;
  /** O quanto resiste a escorregar sobre si mesmo. */
  thick: number;
  /** Se gruda nas paredes. */
  sticky: boolean;
  /** Tensão da superfície: junta em gotas e arredonda. */
  tension: number;
  /** De 0 a 1, quanto do movimento miúdo sobrevive a cada passo. */
  lively: number;
  /** Quanto do balanço se perde por segundo. */
  tire: number;
};
export const NATURES = {
  water: { gravity: 13, thick: 0, sticky: false, tension: 0.0006, lively: 0.5, tire: 0.45 },
  honey: { gravity: 13, thick: 0.05, sticky: true, tension: 0.003, lively: 0, tire: 17 },
  metal: { gravity: 24, thick: 0, sticky: false, tension: 0.004, lively: 0.4, tire: 0.5 },
} satisfies Record<string, Nature>;
export type LiquidId = keyof typeof NATURES;
export const LIQUIDS = Object.keys(NATURES) as LiquidId[];

/** A mão: empurra o líquido em volta dela, e parada não faz nada. */
export type Hand = { x: number; y: number; dx: number; dy: number; radius: number };
export type Fluid = ReturnType<typeof createFluid>;

const PER_CELL = 4;
const FASTEST = 9;
const clamp = (value: number, low: number, high: number) => (value < low ? low : value > high ? high : value);

type Options = { width: number; /** Células na altura. */ rows: number; /** Parte do recipiente que o líquido ocupa. */ fill: number; nature: Nature };

export function createFluid({ width: wanted, rows, fill, nature }: Options) {
  const size = 1 / rows;
  const cols = Math.max(8, Math.round(wanted / size));
  const width = cols * size;
  const cells = cols * rows;
  const wide = cols + 1;
  const count = Math.round(cells * fill * PER_CELL);

  const place = new Float32Array(count * 2);
  const speed = new Float32Array(count * 2);
  const spin = new Float32Array(count * 4);

  const u = new Float32Array(wide * rows);
  const v = new Float32Array(cols * (rows + 1));
  const oldU = new Float32Array(u.length);
  const oldV = new Float32Array(v.length);
  const massU = new Float32Array(u.length);
  const massV = new Float32Array(v.length);
  const crowd = new Float32Array(cells);
  const soft = new Float32Array(cells);
  const bend = new Float32Array(cells);
  /** Pressão e deslocamento têm uma moldura de zeros em volta, para o laço de dentro não perguntar pela parede. */
  const ring = cols + 2;
  const press = new Float32Array(ring * (rows + 2));
  const shove = new Float32Array(ring * (rows + 2));
  const wet = new Uint8Array(cells);
  const list = new Int32Array(cells);
  const framed = new Int32Array(cells);
  const share = new Float32Array(cells);
  const source = new Float32Array(cells);
  let many = 0;
  const frame = (cell: number) => (cell % cols) + 1 + (Math.floor(cell / cols) + 1) * ring;
  /** Resolve `field` em todas as células cheias, cada uma equilibrada com as quatro vizinhas. */
  const balance = (field: Float32Array, turns: number, over: number) => {
    for (let turn = 0; turn < turns; turn++)
      for (let which = 0; which < many; which++) {
        const at = framed[which];
        const value = field[at];
        field[at] = value + ((source[which] + field[at - 1] + field[at + 1] + field[at - ring] + field[at + ring]) * share[which] - value) * over;
      }
  };

  /** Despeja tudo de um lado, no alto: a primeira coisa que se vê é uma onda. */
  const pour = () => {
    const step = size / 2;
    const across = Math.max(4, Math.floor((width * 0.5) / step));
    for (let at = 0; at < count; at++) {
      const row = Math.floor(at / across);
      place[at * 2] = ((at % across) + 0.5) * step;
      place[at * 2 + 1] = 0.999 - (row + 0.5) * step;
    }
    speed.fill(0);
    spin.fill(0);
    press.fill(0);
  };
  pour();

  /** Quanta matéria há em cada célula, com 1 para cheia. */
  function weigh() {
    crowd.fill(0);
    for (let at = 0; at < count * 2; at += 2) {
      // Somar 1 antes de cortar mantém o número positivo, e o corte vira arredondar para baixo.
      const x = place[at] * rows + 0.5;
      const y = place[at + 1] * rows + 0.5;
      const i = x | 0;
      const j = y | 0;
      const tx = x - i;
      const ty = y - j;
      // O que cairia dentro da parede conta para a célula encostada nela.
      const left = i > 0 ? i - 1 : 0;
      const right = i < cols ? i : cols - 1;
      const up = (j > 0 ? j - 1 : 0) * cols;
      const down = (j < rows ? j : rows - 1) * cols;
      crowd[left + up] += (1 - tx) * (1 - ty);
      crowd[right + up] += tx * (1 - ty);
      crowd[left + down] += (1 - tx) * ty;
      crowd[right + down] += tx * ty;
    }
    many = 0;
    for (let cell = 0; cell < cells; cell++) {
      crowd[cell] /= PER_CELL;
      wet[cell] = crowd[cell] > 0.5 ? 1 : 0;
      if (!wet[cell]) continue;
      framed[many] = frame(cell);
      list[many++] = cell;
    }
  }

  /** Afasta as partículas apertadas e junta as frouxas: é isto que mantém o volume. */
  function settle(turns: number) {
    shove.fill(0);
    for (let which = 0; which < many; which++) {
      const cell = list[which];
      const i = cell % cols;
      const left = i > 0;
      const right = i < cols - 1;
      const up = cell >= cols;
      const down = cell < cells - cols;
      const inner = (!left || wet[cell - 1]) && (!right || wet[cell + 1]) && (!up || wet[cell - cols]) && (!down || wet[cell + cols]);
      source[which] = clamp(crowd[cell] - 1, inner ? -0.25 : 0, 0.5);
      share[which] = 1 / (Number(left) + Number(right) + Number(up) + Number(down));
    }
    balance(shove, turns, 1.6);
    // O deslocamento em cada face é a diferença entre as duas células; na parede é zero.
    for (let j = 0; j < rows; j++) for (let i = 1, at = (j + 1) * ring + 1, face = j * wide + 1; i < cols; i++, at++, face++) oldU[face] = shove[at] - shove[at + 1];
    for (let j = 1; j < rows; j++) for (let i = 0, at = j * ring + 1, face = j * cols; i < cols; i++, at++, face++) oldV[face] = shove[at] - shove[at + ring];
    for (let j = 0; j < rows; j++) oldU[j * wide] = oldU[j * wide + cols] = 0;
    for (let i = 0; i < cols; i++) oldV[i] = oldV[i + rows * cols] = 0;
    for (let at = 0; at < count * 2; at += 2) {
      const x = place[at] * rows;
      const y = place[at + 1] * rows;
      const i = clamp(Math.floor(x), 0, cols - 1);
      const j = clamp(Math.floor(y), 0, rows - 1);
      if (!wet[i + j * cols]) continue;
      const j0 = clamp(Math.floor(y - 0.5), 0, rows - 2);
      const i0 = clamp(Math.floor(x - 0.5), 0, cols - 2);
      const fx = x - i;
      const fy = y - j;
      const ty = clamp(y - 0.5 - j0, 0, 1);
      const tx = clamp(x - 0.5 - i0, 0, 1);
      const a = i + j0 * wide;
      const b = i0 + j * cols;
      const dx = ((1 - fx) * oldU[a] + fx * oldU[a + 1]) * (1 - ty) + ((1 - fx) * oldU[a + wide] + fx * oldU[a + wide + 1]) * ty;
      const dy = ((1 - fy) * oldV[b] + fy * oldV[b + cols]) * (1 - tx) + ((1 - fy) * oldV[b + 1] + fy * oldV[b + cols + 1]) * tx;
      place[at] = clamp(place[at] + clamp(dx, -0.35, 0.35) * size, 1e-4, width - 1e-4);
      place[at + 1] = clamp(place[at + 1] + clamp(dy, -0.35, 0.35) * size, 1e-4, 1 - 1e-4);
    }
  }

  /** Uma direção por vez: as partículas dão velocidade à grade... */
  function give(grid: Float32Array, mass: Float32Array, axis: 0 | 1) {
    const [across, down] = axis === 0 ? [wide, rows] : [cols, rows + 1];
    const [sx, sy] = axis === 0 ? [0, 0.5] : [0.5, 0];
    grid.fill(0);
    mass.fill(0);
    for (let at = 0; at < count; at++) {
      const x = place[at * 2] * rows - sx;
      const y = place[at * 2 + 1] * rows - sy;
      const i = x > 0 ? Math.min(x | 0, across - 2) : 0;
      const j = y > 0 ? Math.min(y | 0, down - 2) : 0;
      const tx = x > i ? Math.min(1, x - i) : 0;
      const ty = y > j ? Math.min(1, y - j) : 0;
      const gx = spin[at * 4 + axis * 2];
      const gy = spin[at * 4 + axis * 2 + 1];
      const base = speed[at * 2 + axis] - gx * tx - gy * ty;
      const cell = i + j * across;
      const wa = (1 - tx) * (1 - ty);
      const wb = tx * (1 - ty);
      const wc = (1 - tx) * ty;
      const wd = tx * ty;
      grid[cell] += wa * base;
      grid[cell + 1] += wb * (base + gx);
      grid[cell + across] += wc * (base + gy);
      grid[cell + across + 1] += wd * (base + gx + gy);
      mass[cell] += wa;
      mass[cell + 1] += wb;
      mass[cell + across] += wc;
      mass[cell + across + 1] += wd;
    }
    for (let cell = 0; cell < grid.length; cell++) if (mass[cell] > 1e-5) grid[cell] /= mass[cell];
  }
  /** ...e a grade devolve, já corrigida, com o giro em volta de cada uma. */
  function take(grid: Float32Array, old: Float32Array, mass: Float32Array, axis: 0 | 1, lively: number) {
    const [across, down] = axis === 0 ? [wide, rows] : [cols, rows + 1];
    const [sx, sy] = axis === 0 ? [0, 0.5] : [0.5, 0];
    for (let at = 0; at < count; at++) {
      const x = place[at * 2] * rows - sx;
      const y = place[at * 2 + 1] * rows - sy;
      const i = x > 0 ? Math.min(x | 0, across - 2) : 0;
      const j = y > 0 ? Math.min(y | 0, down - 2) : 0;
      const tx = x > i ? Math.min(1, x - i) : 0;
      const ty = y > j ? Math.min(1, y - j) : 0;
      const a = i + j * across;
      const b = a + 1;
      const c = a + across;
      const d = c + 1;
      const wa = mass[a] === 0 ? 0 : (1 - tx) * (1 - ty);
      const wb = mass[b] === 0 ? 0 : tx * (1 - ty);
      const wc = mass[c] === 0 ? 0 : (1 - tx) * ty;
      const wd = mass[d] === 0 ? 0 : tx * ty;
      const total = wa + wb + wc + wd;
      if (total < 1e-4) continue;
      const smooth = (wa * grid[a] + wb * grid[b] + wc * grid[c] + wd * grid[d]) / total;
      let own = smooth;
      if (lively) {
        const was = (wa * old[a] + wb * old[b] + wc * old[c] + wd * old[d]) / total;
        own += lively * (speed[at * 2 + axis] - was);
      }
      speed[at * 2 + axis] = clamp(own, -FASTEST, FASTEST);
      const whole = total > 0.999;
      spin[at * 4 + axis * 2] = whole ? (1 - ty) * (grid[b] - grid[a]) + ty * (grid[d] - grid[c]) : 0;
      spin[at * 4 + axis * 2 + 1] = whole ? (1 - tx) * (grid[c] - grid[a]) + tx * (grid[d] - grid[b]) : 0;
    }
  }
  /** Faces sem ninguém por perto copiam as vizinhas, para a borda não frear o líquido. */
  function reach(grid: Float32Array, mass: Float32Array, across: number) {
    for (let cell = 0; cell < grid.length; cell++) {
      if (mass[cell] > 1e-5) continue;
      const i = cell % across;
      let [sum, near] = [0, 0];
      if (i > 0 && mass[cell - 1] > 1e-5) [sum, near] = [sum + grid[cell - 1], near + 1];
      if (i < across - 1 && mass[cell + 1] > 1e-5) [sum, near] = [sum + grid[cell + 1], near + 1];
      if (cell >= across && mass[cell - across] > 1e-5) [sum, near] = [sum + grid[cell - across], near + 1];
      if (cell < grid.length - across && mass[cell + across] > 1e-5) [sum, near] = [sum + grid[cell + across], near + 1];
      if (near) [grid[cell], mass[cell]] = [sum / near, -1];
    }
  }

  /** Vizinhas se arrastam. Resolvido de uma vez, aguenta até mel sem explodir. */
  function drag(grid: Float32Array, mass: Float32Array, across: number, axis: 0 | 1, amount: number, turns: number) {
    const before = axis === 0 ? oldU : oldV;
    before.set(grid);
    const down = grid.length / across;
    for (let turn = 0; turn < turns; turn++)
      for (let j = 0; j < down; j++)
        for (let i = 0; i < across; i++) {
          const cell = i + j * across;
          if (mass[cell] <= 1e-5) continue;
          let [sum, near] = [0, 0];
          const see = (inside: boolean, next: number, wall: boolean) => {
            if (inside) {
              if (mass[next] > 1e-5) [sum, near] = [sum + grid[next], near + 1];
            } else if (wall && nature.sticky) near += 2;
          };
          see(i > 0, cell - 1, axis === 1);
          see(i < across - 1, cell + 1, axis === 1);
          see(j > 0, cell - across, axis === 0);
          see(j < down - 1, cell + across, axis === 0);
          grid[cell] = (before[cell] + amount * sum) / (1 + amount * near);
        }
  }

  /** A curva da superfície, tirada de uma versão borrada da matéria. Só importa perto da borda. */
  function curve() {
    const line = (j: number) => clamp(j, 0, rows - 1) * cols;
    for (let j = 0; j < rows; j++) {
      const up = line(j - 1);
      const mid = line(j);
      const down = line(j + 1);
      for (let i = 0; i < cols; i++) {
        const l = i ? i - 1 : 0;
        const r = i < cols - 1 ? i + 1 : i;
        soft[mid + i] = (crowd[mid + i] * 4 + (crowd[mid + l] + crowd[mid + r] + crowd[up + i] + crowd[down + i]) * 2 + crowd[up + l] + crowd[up + r] + crowd[down + l] + crowd[down + r]) / 16;
      }
    }
    for (let j = 0; j < rows; j++) {
      const up = line(j - 1);
      const mid = line(j);
      const down = line(j + 1);
      for (let i = 0; i < cols; i++) {
        const cell = mid + i;
        bend[cell] = 0;
        const own = soft[cell];
        if (own < 0.04 || own > 0.96) continue;
        const l = i ? i - 1 : 0;
        const r = i < cols - 1 ? i + 1 : i;
        const dx = (soft[mid + r] - soft[mid + l]) / 2;
        const dy = (soft[down + i] - soft[up + i]) / 2;
        const slope = dx * dx + dy * dy;
        if (slope < 0.004) continue;
        const cross = (soft[down + r] - soft[down + l] - soft[up + r] + soft[up + l]) / 4;
        const turn = -((soft[mid + r] + soft[mid + l] - 2 * own) * dy * dy - 2 * dx * dy * cross + (soft[down + i] + soft[up + i] - 2 * own) * dx * dx);
        bend[cell] = clamp(turn / (slope * Math.sqrt(slope)), -1, 1) * rows;
      }
    }
  }

  /** Quanto da distância até a vizinha vazia ainda é líquido. */
  const thetaOf = (full: number, empty: number) => clamp((full - 0.5) / Math.max(1e-3, full - empty), 0.12, 1);

  function squeeze(seconds: number, turns: number) {
    const pull = nature.tension * seconds * rows;
    if (pull) curve();
    for (let j = 0; j < rows; j++) u[j * wide] = u[cols + j * wide] = 0;
    for (let i = 0; i < cols; i++) v[i] = v[i + rows * cols] = 0;
    for (let cell = 0; cell < cells; cell++) if (!wet[cell]) press[frame(cell)] = 0;
    for (let which = 0; which < many; which++) {
      const cell = list[which];
      const i = cell % cols;
      const j = (cell - i) / cols;
      const face = i + j * wide;
      let rhs = u[face] - u[face + 1] + v[cell] - v[cell + cols];
      let ways = 0;
      for (let side = 0; side < 4; side++) {
        if (side === 0 ? i === 0 : side === 1 ? i === cols - 1 : side === 2 ? j === 0 : j === rows - 1) continue;
        const next = side === 0 ? cell - 1 : side === 1 ? cell + 1 : side === 2 ? cell - cols : cell + cols;
        if (wet[next]) ways += 1;
        else {
          const near = 1 / thetaOf(crowd[cell], crowd[next]);
          ways += near;
          if (pull) rhs += near * pull * (bend[cell] + bend[next]) * 0.5;
        }
      }
      source[which] = rhs;
      share[which] = ways ? 1 / ways : 0;
    }
    balance(press, turns, 1.75);
    const drop = (a: number, b: number) => {
      // A diferença de pressão entre duas células, com a superfície no lugar certo.
      if (wet[a] && wet[b]) return press[frame(a)] - press[frame(b)];
      const [full, empty] = wet[a] ? [a, b] : [b, a];
      const edge = pull ? pull * (bend[full] + bend[empty]) * 0.5 : 0;
      const push = (press[frame(full)] - edge) / thetaOf(crowd[full], crowd[empty]);
      return wet[a] ? push : -push;
    };
    for (let j = 0; j < rows; j++)
      for (let i = 1; i < cols; i++) {
        const cell = i + j * cols;
        if (!wet[cell] && !wet[cell - 1]) continue;
        const face = i + j * wide;
        u[face] += drop(cell - 1, cell);
        if (massU[face] <= 1e-5) massU[face] = -1;
      }
    for (let j = 1; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const cell = i + j * cols;
        if (!wet[cell] && !wet[cell - cols]) continue;
        v[cell] += drop(cell - cols, cell);
        if (massV[cell] <= 1e-5) massV[cell] = -1;
      }
  }

  function advance(seconds: number, gx: number, gy: number, hand: Hand | null, turns: number) {
    for (let at = 0; at < count * 2; at += 2) {
      place[at] = clamp(place[at] + speed[at] * seconds, 1e-4, width - 1e-4);
      place[at + 1] = clamp(place[at + 1] + speed[at + 1] * seconds, 1e-4, 1 - 1e-4);
    }
    weigh();
    settle(Math.ceil(turns * 0.5));
    weigh();
    give(u, massU, 0);
    give(v, massV, 1);
    reach(u, massU, wide);
    reach(v, massV, cols);
    if (nature.lively) {
      oldU.set(u);
      oldV.set(v);
    }
    const ax = gx * nature.gravity * seconds;
    const ay = gy * nature.gravity * seconds;
    const kept = Math.exp(-seconds * nature.tire);
    for (let face = 0; face < u.length; face++) if (massU[face] !== 0) u[face] = u[face] * kept + ax;
    for (let face = 0; face < v.length; face++) if (massV[face] !== 0) v[face] = v[face] * kept + ay;
    if (hand && (hand.dx || hand.dy)) {
      const follow = 1 - Math.exp(-seconds * 26);
      const near = (x: number, y: number) => {
        const far = Math.hypot(x - hand.x, y - hand.y) / hand.radius;
        return far >= 1 ? 0 : (1 - far * far) ** 2 * follow;
      };
      for (let face = 0; face < u.length; face++) if (massU[face] !== 0) u[face] += (hand.dx - u[face]) * near((face % wide) * size, (Math.floor(face / wide) + 0.5) * size);
      for (let face = 0; face < v.length; face++) if (massV[face] !== 0) v[face] += (hand.dy - v[face]) * near(((face % cols) + 0.5) * size, Math.floor(face / cols) * size);
    }
    if (nature.thick) {
      const amount = nature.thick * seconds * rows * rows;
      const rounds = amount > 0.5 ? 6 : 3;
      drag(u, massU, wide, 0, amount, rounds);
      drag(v, massV, cols, 1, amount, rounds);
    }
    squeeze(seconds, turns);
    reach(u, massU, wide);
    reach(v, massV, cols);
    take(u, oldU, massU, 0, nature.lively);
    take(v, oldV, massV, 1, nature.lively);
  }

  return {
    count,
    width,
    size,
    /** Posição de cada partícula: x, y, x, y... */
    place,
    speed,
    /** Quanta matéria há em cada célula. */
    crowd,
    cols,
    rows,
    pour,
    /** Fica como `other`, que pode ter outra grade ou outro formato. */
    follow(other: { count: number; width: number; place: Float32Array; speed: Float32Array }) {
      for (let at = 0; at < count; at++) {
        const from = Math.min(other.count - 1, Math.floor(((at + 0.5) * other.count) / count));
        for (const axis of [0, 1]) {
          const long = axis === 0 ? width : 1;
          // Duas cópias da mesma partícula não podem cair no mesmo ponto.
          const apart = (((at * (axis ? 0.754877 : 0.56984)) % 1) - 0.5) * size;
          place[at * 2 + axis] = clamp((other.place[from * 2 + axis] / (axis === 0 ? other.width : 1)) * long + apart, 1e-4, long - 1e-4);
          speed[at * 2 + axis] = other.speed[from * 2 + axis];
        }
      }
      spin.fill(0);
    },
    /** Troca o líquido sem derramar o que já está lá. */
    become(next: Nature) {
      nature = next;
      press.fill(0);
    },
    /** `gx` e `gy` dizem para onde a gravidade puxa; 1 é o peso normal. */
    step(seconds: number, gx: number, gy: number, hand: Hand | null, turns = 30) {
      let fastest = 0;
      for (let at = 0; at < speed.length; at += 6) fastest = Math.max(fastest, Math.abs(speed[at]), Math.abs(speed[at + 1]));
      const parts = clamp(Math.ceil(fastest * seconds * rows * 0.3), 1, 2);
      for (let part = 0; part < parts; part++) advance(seconds / parts, gx, gy, hand, turns);
    },
    /** Um tranco de verdade: o recipiente inteiro sai do lugar, e o líquido fica para trás. */
    jolt(dx: number, dy: number) {
      for (let at = 0; at < speed.length; at += 2) {
        speed[at] += dx;
        speed[at + 1] += dy;
      }
    },
    /** Para onde o líquido vai, somado: some de repente quando ele bate em uma parede. */
    momentum() {
      let [x, y, seen] = [0, 0, 0];
      for (let at = 0; at < speed.length; at += 14, seen++) {
        x += speed[at];
        y += speed[at + 1];
      }
      return { x: x / seen, y: y / seen };
    },
    /** A velocidade média, para o som. */
    energy() {
      let sum = 0;
      let seen = 0;
      for (let at = 0; at < speed.length; at += 14, seen++) sum += Math.hypot(speed[at], speed[at + 1]);
      return sum / Math.max(1, seen);
    },
  };
}
