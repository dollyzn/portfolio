/**
 * Um líquido em duas dimensões pelo método FLIP: as partículas carregam a água,
 * e uma grade garante que ela não se comprima. A altura do recipiente é 1 e `y`
 * cresce para baixo, como na tela.
 */
const AIR = 0;
const WATER = 1;
const SOLID = 2;

/** Quanto do movimento vem das partículas. Perto de 1 espirra mais; menos que isso vira mel. */
const FLIP = 0.94;
const OVER = 1.9;
const FASTEST = 6;

export type Paddle = { x: number; y: number; dx: number; dy: number; radius: number };
type Options = { width: number; /** Células na altura. */ rows: number; /** Parte do recipiente que o líquido ocupa. */ fill: number };

export type Fluid = ReturnType<typeof createFluid>;

export function createFluid({ width, rows, fill }: Options) {
  const size = 1 / rows;
  const ny = rows + 2;
  const nx = Math.ceil(width / size) + 2;
  const cells = nx * ny;
  const u = new Float32Array(cells);
  const v = new Float32Array(cells);
  const weightU = new Float32Array(cells);
  const weightV = new Float32Array(cells);
  const beforeU = new Float32Array(cells);
  const beforeV = new Float32Array(cells);
  const open = new Float32Array(cells);
  const kind = new Uint8Array(cells);
  const crowd = new Float32Array(cells);
  let rest = 0;

  /** Raio de cada partícula: duas por lado de célula. */
  const radius = size * 0.29;
  const step = radius * 2;
  const count = Math.floor((width * fill) / (step * step * 0.92));
  const place = new Float32Array(count * 2);
  const speed = new Float32Array(count * 2);

  // Busca de vizinhas: as partículas ordenadas por quadradinho.
  const across = Math.ceil(width / step) + 1;
  const down = Math.ceil(1 / step) + 1;
  const first = new Int32Array(across * down + 1);
  const sorted = new Int32Array(count);

  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) open[i * ny + j] = i === 0 || i === nx - 1 || j === 0 || j === ny - 1 ? 0 : 1;

  /** Começa como uma coluna no alto, que despenca. */
  const pour = () => {
    const wide = Math.max(width * 0.34, step * 8);
    const perRow = Math.floor(wide / step);
    for (let at = 0; at < count; at++) {
      const row = Math.floor(at / perRow);
      place[at * 2] = width * 0.5 - wide / 2 + (at % perRow) * step + (row % 2) * radius;
      place[at * 2 + 1] = 0.62 - row * step * 0.9;
      speed[at * 2] = 0;
      speed[at * 2 + 1] = 1.2;
    }
  };
  pour();

  const clamp = (value: number, low: number, high: number) => (value < low ? low : value > high ? high : value);

  function move(seconds: number, gx: number, gy: number) {
    for (let at = 0; at < count * 2; at += 2) {
      speed[at] = clamp(speed[at] + gx * seconds, -FASTEST, FASTEST);
      speed[at + 1] = clamp(speed[at + 1] + gy * seconds, -FASTEST, FASTEST);
      place[at] += speed[at] * seconds;
      place[at + 1] += speed[at + 1] * seconds;
    }
  }

  function spread() {
    const slot = (at: number) => clamp(Math.floor(place[at * 2] / step), 0, across - 1) * down + clamp(Math.floor(place[at * 2 + 1] / step), 0, down - 1);
    first.fill(0);
    for (let at = 0; at < count; at++) first[slot(at)]++;
    let sum = 0;
    for (let at = 0; at < across * down; at++) first[at] = sum += first[at];
    first[across * down] = sum;
    for (let at = 0; at < count; at++) sorted[--first[slot(at)]] = at;
    const least = step * step;
    for (let at = 0; at < count; at++) {
      const x = place[at * 2];
      const y = place[at * 2 + 1];
      const column = Math.floor(x / step);
      const row = Math.floor(y / step);
      for (let i = Math.max(0, column - 1); i <= Math.min(across - 1, column + 1); i++)
        for (let j = Math.max(0, row - 1); j <= Math.min(down - 1, row + 1); j++)
          for (let near = first[i * down + j]; near < first[i * down + j + 1]; near++) {
            const other = sorted[near];
            if (other <= at) continue;
            const dx = place[other * 2] - place[at * 2];
            const dy = place[other * 2 + 1] - place[at * 2 + 1];
            const square = dx * dx + dy * dy;
            if (square > least || square === 0) continue;
            const distance = Math.sqrt(square);
            const push = (0.5 * (step - distance)) / distance;
            place[at * 2] -= dx * push;
            place[at * 2 + 1] -= dy * push;
            place[other * 2] += dx * push;
            place[other * 2 + 1] += dy * push;
          }
    }
  }

  function collide(paddle: Paddle | null) {
    const [right, bottom] = [width - radius, 1 - radius];
    for (let at = 0; at < count * 2; at += 2) {
      if (paddle) {
        const dx = place[at] - paddle.x;
        const dy = place[at + 1] - paddle.y;
        const distance = Math.hypot(dx, dy);
        if (distance < paddle.radius) {
          speed[at] = paddle.dx;
          speed[at + 1] = paddle.dy;
          const push = (paddle.radius - distance) / Math.max(distance, 1e-4);
          place[at] += dx * push * 0.4;
          place[at + 1] += dy * push * 0.4;
        }
      }
      if (place[at] < radius) [place[at], speed[at]] = [radius, 0];
      else if (place[at] > right) [place[at], speed[at]] = [right, 0];
      if (place[at + 1] > bottom) [place[at + 1], speed[at + 1]] = [bottom, 0];
      // Em cima só vale depois de ter entrado: no começo ele vem de fora da tela.
      else if (place[at + 1] < radius && speed[at + 1] < 0) [place[at + 1], speed[at + 1]] = [Math.max(place[at + 1], radius), 0];
    }
  }

  /** Leva a velocidade das partículas para a grade, ou de volta, uma direção por vez. */
  function transfer(toGrid: boolean, grid: Float32Array, before: Float32Array, weight: Float32Array, axis: 0 | 1) {
    const shiftX = axis === 0 ? 0 : 0.5;
    const shiftY = axis === 0 ? 0.5 : 0;
    const beside = axis === 0 ? ny : 1;
    if (toGrid) {
      grid.fill(0);
      weight.fill(0);
    }
    for (let at = 0; at < count; at++) {
      const x = clamp(place[at * 2] / size + 1 - shiftX, 1 - shiftX, nx - 1.001 - shiftX);
      const y = clamp(place[at * 2 + 1] / size + 1 - shiftY, 1 - shiftY, ny - 1.001 - shiftY);
      const i = Math.floor(x);
      const j = Math.floor(y);
      const [tx, ty] = [x - i, y - j];
      const a = i * ny + j;
      const [b, c, d] = [a + ny, a + ny + 1, a + 1];
      const [wa, wb, wc, wd] = [(1 - tx) * (1 - ty), tx * (1 - ty), tx * ty, (1 - tx) * ty];
      const mine = at * 2 + axis;
      if (toGrid) {
        const value = speed[mine];
        grid[a] += value * wa;
        grid[b] += value * wb;
        grid[c] += value * wc;
        grid[d] += value * wd;
        weight[a] += wa;
        weight[b] += wb;
        weight[c] += wc;
        weight[d] += wd;
        continue;
      }
      // Face entre duas células de ar não tem o que dizer.
      const says = (cell: number) => (kind[cell] !== AIR || kind[cell - beside] !== AIR ? 1 : 0);
      const [va, vb, vc, vd] = [says(a) * wa, says(b) * wb, says(c) * wc, says(d) * wd];
      const total = va + vb + vc + vd;
      if (total === 0) continue;
      const smooth = (va * grid[a] + vb * grid[b] + vc * grid[c] + vd * grid[d]) / total;
      const change = (va * (grid[a] - before[a]) + vb * (grid[b] - before[b]) + vc * (grid[c] - before[c]) + vd * (grid[d] - before[d])) / total;
      speed[mine] = (1 - FLIP) * smooth + FLIP * (speed[mine] + change);
    }
    if (toGrid) for (let cell = 0; cell < cells; cell++) if (weight[cell] > 0) grid[cell] /= weight[cell];
  }

  function mark() {
    crowd.fill(0);
    for (let cell = 0; cell < cells; cell++) kind[cell] = open[cell] === 0 ? SOLID : AIR;
    for (let at = 0; at < count; at++) {
      const px = place[at * 2] / size + 1;
      const py = place[at * 2 + 1] / size + 1;
      const inside = clamp(Math.floor(px), 1, nx - 2) * ny + clamp(Math.floor(py), 1, ny - 2);
      if (kind[inside] === AIR) kind[inside] = WATER;
      const x = clamp(px - 0.5, 0, nx - 1.001);
      const y = clamp(py - 0.5, 0, ny - 1.001);
      const i = Math.floor(x);
      const j = Math.floor(y);
      const [tx, ty] = [x - i, y - j];
      crowd[i * ny + j] += (1 - tx) * (1 - ty);
      crowd[(i + 1) * ny + j] += tx * (1 - ty);
      crowd[(i + 1) * ny + j + 1] += tx * ty;
      crowd[i * ny + j + 1] += (1 - tx) * ty;
    }
    if (rest === 0) {
      let sum = 0;
      let wet = 0;
      for (let cell = 0; cell < cells; cell++) if (kind[cell] === WATER) [sum, wet] = [sum + crowd[cell], wet + 1];
      rest = wet ? sum / wet : 0;
    }
  }

  function squeeze(turns: number) {
    beforeU.set(u);
    beforeV.set(v);
    for (let turn = 0; turn < turns; turn++)
      for (let i = 1; i < nx - 1; i++)
        for (let j = 1; j < ny - 1; j++) {
          const cell = i * ny + j;
          if (kind[cell] !== WATER) continue;
          const [left, right, top, bottom] = [open[cell - ny], open[cell + ny], open[cell - 1], open[cell + 1]];
          const ways = left + right + top + bottom;
          if (ways === 0) continue;
          let out = u[cell + ny] - u[cell] + v[cell + 1] - v[cell];
          // Apertadas demais: empurra um pouco para fora, senão o líquido encolhe com o tempo.
          if (rest > 0 && crowd[cell] > rest) out -= crowd[cell] - rest;
          const push = (-out / ways) * OVER;
          u[cell] -= left * push;
          u[cell + ny] += right * push;
          v[cell] -= top * push;
          v[cell + 1] += bottom * push;
        }
  }

  function walls(paddle: Paddle | null) {
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const cell = i * ny + j;
        const edge = i === 0 || i === nx - 1 || j === 0 || j === ny - 1;
        const held = paddle && Math.hypot((i - 0.5) * size - paddle.x, (j - 0.5) * size - paddle.y) < paddle.radius;
        open[cell] = edge || held ? 0 : 1;
      }
  }
  function hold(paddle: Paddle | null) {
    for (let i = 1; i < nx; i++)
      for (let j = 1; j < ny; j++) {
        const cell = i * ny + j;
        const edgeX = i === 1 || i === nx - 1;
        const edgeY = j === 1 || j === ny - 1;
        if (edgeX) u[cell] = 0;
        else if (paddle && (open[cell] === 0 || open[cell - ny] === 0)) u[cell] = paddle.dx;
        if (edgeY) v[cell] = 0;
        else if (paddle && (open[cell] === 0 || open[cell - 1] === 0)) v[cell] = paddle.dy;
      }
  }

  return {
    count,
    radius,
    width,
    /** Posição de cada partícula: x, y, x, y... */
    place,
    speed,
    pour,
    /** `gx` e `gy` são a gravidade, em alturas por segundo ao quadrado. */
    step(seconds: number, gx: number, gy: number, paddle: Paddle | null, turns = 32) {
      move(seconds, gx, gy);
      spread();
      collide(paddle);
      walls(paddle);
      transfer(true, u, beforeU, weightU, 0);
      transfer(true, v, beforeV, weightV, 1);
      mark();
      hold(paddle);
      squeeze(turns);
      transfer(false, u, beforeU, weightU, 0);
      transfer(false, v, beforeV, weightV, 1);
    },
    /** Um tranco: tudo salta para cima e para os lados. */
    jolt(force: number, roll: () => number = Math.random) {
      for (let at = 0; at < count * 2; at += 2) {
        speed[at] += (roll() - 0.5) * force * 1.6;
        speed[at + 1] -= roll() * force;
      }
    },
    /** A velocidade média, para o som. */
    energy() {
      let sum = 0;
      const stride = 14;
      for (let at = 0; at < count * 2; at += stride) sum += Math.hypot(speed[at], speed[at + 1]);
      return sum / Math.max(1, Math.floor((count * 2) / stride));
    },
  };
}
