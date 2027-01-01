/**
 * Os bichos, desenhados como gravura: a forma em tinta escura e os claros cavados com a
 * goiva. Cada um olha para a direita, com os pés em y = 0. Cem unidades são uns dois palmos.
 */
export type Inks = { /** O fundo da folha. */ page: string; /** Os claros dos bichos. */ paper: string; ink: string; leaf: string; water: string; sun: string; gold: string; sky: string; /** O que escurece tudo no fim. */ dusk: string };
type Pen = CanvasRenderingContext2D;

const shapes = new Map<string, Path2D>();
const shapeOf = (path: string) => {
  let shape = shapes.get(path);
  if (!shape) shapes.set(path, (shape = new Path2D(path)));
  return shape;
};
const fill = (pen: Pen, path: string, colour: string) => {
  pen.fillStyle = colour;
  pen.fill(shapeOf(path));
};
const line = (pen: Pen, path: string, colour: string, width: number) => {
  pen.strokeStyle = colour;
  pen.lineWidth = width;
  pen.lineCap = pen.lineJoin = "round";
  pen.stroke(shapeOf(path));
};
const dot = (pen: Pen, x: number, y: number, r: number, colour: string, tall = r) => {
  pen.fillStyle = colour;
  pen.beginPath();
  pen.ellipse(x, y, r, tall, 0, 0, 7);
  pen.fill();
};
/** Um corte de goiva: fino nas pontas e gordo no meio. */
export const cut = (pen: Pen, x: number, y: number, angle: number, long: number, wide: number) => {
  const [dx, dy] = [(Math.cos(angle) * long) / 2, (Math.sin(angle) * long) / 2];
  const [nx, ny] = [-Math.sin(angle) * wide, Math.cos(angle) * wide];
  pen.moveTo(x - dx, y - dy);
  pen.quadraticCurveTo(x + nx, y + ny, x + dx, y + dy);
  pen.quadraticCurveTo(x - nx, y - ny, x - dx, y - dy);
};
/** Um número sempre igual para o mesmo lugar: a goiva não treme de um quadro para outro. */
export const luck = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};
/** Pelo ou pena: cortes em fileira dentro de uma forma. */
function fur(pen: Pen, path: string, colour: string, box: readonly [number, number, number, number], step: number, angle: (x: number, y: number) => number, thick = 1) {
  pen.save();
  pen.clip(shapeOf(path));
  pen.fillStyle = colour;
  pen.beginPath();
  let seed = box[0] * 3 + box[1];
  for (let y = box[1]; y < box[3]; y += step * 0.62)
    for (let x = box[0]; x < box[2]; x += step * 1.5) {
      seed++;
      if (luck(seed) < 0.24) continue;
      const [px, py] = [x + (luck(seed + 0.3) - 0.5) * step, y + (luck(seed + 0.6) - 0.5) * step * 0.5];
      cut(pen, px, py, angle(px, py), step * (0.7 + luck(seed + 0.9) * 0.7), thick * (0.6 + luck(seed + 0.1) * 0.7));
    }
  pen.fill();
  pen.restore();
}
/** O olho que pisca: aberto de 0 a 1. */
const blinkAt = (time: number, every: number) => (time % every < 0.16 ? 0.1 : 1);

const CAPY = "M-72 -22C-88 -40 -86 -78 -52 -88C-20 -98 18 -92 38 -86C44 -92 50 -100 62 -102C78 -104 96 -98 106 -92C114 -86 114 -66 108 -60C96 -54 80 -54 68 -52C62 -38 58 -28 52 -20C20 -10 -40 -10 -72 -22Z";
export function capybara(pen: Pen, inks: Inks, time: number, { walk = 0, small = false }: { walk?: number; small?: boolean } = {}) {
  const leg = (x: number, phase: number) => {
    const swing = Math.sin(walk * 9 + phase) * (walk ? 9 : 0);
    fill(pen, `M${x - 9} -30L${x + 9} -30L${x + 7 + swing} -5L${x + 13 + swing} 0L${x - 6 + swing} 0Z`, inks.ink);
  };
  leg(-36, 2);
  leg(44, 0);
  leg(-58, 0);
  leg(28, 2);
  fill(pen, CAPY, inks.ink);
  fur(pen, CAPY, inks.sun, [-84, -94, 64, -16], small ? 12 : 9, (x, y) => 0.25 + (x + 20) * 0.004 + (y + 50) * 0.006, small ? 2.2 : 1.7);
  // A orelha, o olho e o focinho quadrado.
  const flick = time % 3.7 < 0.14 ? 3 : 0;
  fill(pen, "M52 -98C48 -112 60 -116 64 -104Z", inks.ink);
  dot(pen, 57 + flick * 0.3, -104, 3, inks.sun);
  dot(pen, 80, -88, 5.5, inks.paper, 5.5 * blinkAt(time + 1, 4.3));
  dot(pen, 81, -88, 3, inks.ink, 3 * blinkAt(time + 1, 4.3));
  line(pen, "M104 -86C107 -85 108 -83 107 -81M86 -64C94 -62 101 -64 106 -69", inks.paper, 2);
}

const HERON = "M-46 -96C-40 -112 -14 -124 8 -122C18 -128 20 -142 14 -156C8 -172 12 -190 28 -194C40 -197 48 -190 48 -184C40 -184 32 -182 28 -176C22 -166 30 -154 32 -142C36 -118 26 -98 6 -92C-16 -86 -34 -88 -62 -76Z";
export function heron(pen: Pen, inks: Inks, time: number, { dip = 0 }: { dip?: number } = {}) {
  line(pen, "M-4 -92L-6 -46L0 0M8 -94L10 -48L6 0", inks.ink, 3.4);
  pen.save();
  pen.translate(0, -92);
  pen.rotate(dip * 0.5);
  pen.translate(0, 92);
  fill(pen, "M44 -189L88 -178L44 -181Z", inks.gold);
  fill(pen, HERON, inks.paper);
  line(pen, HERON, inks.ink, 2.6);
  line(pen, "M26 -192C14 -196 2 -192 -8 -182", inks.ink, 2.4);
  fur(pen, HERON, inks.ink, [-58, -118, 20, -84], 11, () => 2.9, 0.9);
  dot(pen, 38, -188, 2.4, inks.ink, 2.4 * blinkAt(time, 5.1));
  pen.restore();
}

export function kiskadee(pen: Pen, inks: Inks, time: number, { wing = 0, sing = 0 }: { wing?: number; sing?: number } = {}) {
  line(pen, "M-4 -8L-5 2M6 -8L6 2", inks.ink, 2.4);
  fill(pen, "M-20 -30L-62 2L-50 8L-12 -14Z", inks.ink);
  fill(pen, "M-24 -22C-26 -44 -8 -58 12 -60C30 -62 40 -50 36 -38C34 -18 20 -6 2 -6C-12 -6 -22 -12 -24 -22Z", inks.gold);
  fill(pen, "M-26 -18C-30 -42 -14 -58 8 -58C2 -44 -2 -28 -26 -18Z", inks.ink);
  // A cabeça: a faixa branca entre as duas pretas é o que faz dele um bem-te-vi.
  fill(pen, "M2 -56C6 -72 22 -78 34 -72C42 -68 44 -60 42 -54C32 -46 14 -46 2 -56Z", inks.paper);
  fill(pen, "M4 -62C10 -78 28 -80 38 -70C28 -72 14 -70 4 -62Z", inks.ink);
  fill(pen, "M0 -56C12 -66 30 -66 44 -60C34 -52 16 -50 0 -56Z", inks.ink);
  fill(pen, `M42 -63L62 ${-60 - sing * 5}L42 -58Z`, inks.ink);
  if (sing) fill(pen, `M42 -58L58 ${-56 + sing * 5}L40 -54Z`, inks.ink);
  dot(pen, 31, -61, 2, inks.paper, 2 * blinkAt(time, 3.3));
  if (wing) {
    const lift = Math.sin(time * 34) * wing;
    fill(pen, `M4 -46C-10 ${-60 - lift * 50} -34 ${-66 - lift * 62} -52 ${-50 - lift * 60}C-42 ${-36 - lift * 24} -24 -24 -4 -28Z`, inks.ink);
  } else fur(pen, "M-26 -18C-30 -42 -14 -58 8 -58C2 -44 -2 -28 -26 -18Z", inks.sun, [-28, -52, 6, -16], 9, () => 2.4, 1.3);
}

export function toucan(pen: Pen, inks: Inks, time: number, { wing = 0, open = 0 }: { wing?: number; open?: number } = {}) {
  line(pen, "M-4 -8L-6 2M8 -8L8 2", inks.ink, 3);
  fill(pen, "M-18 -24L-44 34L-26 38L0 -10Z", inks.ink);
  fill(pen, "M-28 -30C-32 -62 -10 -92 18 -98C36 -102 48 -90 46 -76C44 -40 26 -6 2 -6C-16 -6 -26 -14 -28 -30Z", inks.ink);
  fill(pen, "M10 -62C16 -50 34 -48 42 -58C48 -68 48 -84 40 -90C28 -88 12 -78 10 -62Z", inks.paper);
  // O bico: uma canoa laranja com a ponta preta.
  pen.save();
  pen.translate(42, -84);
  pen.rotate(-open * 0.16);
  fill(pen, "M0 -8C22 -22 62 -18 78 10C74 14 70 12 66 8C48 2 20 2 2 4Z", inks.sun);
  fill(pen, "M62 -6C70 -2 76 4 78 10C74 14 70 12 66 8Z", inks.ink);
  line(pen, "M6 -7C24 -14 42 -13 56 -6", inks.gold, 3);
  pen.restore();
  pen.save();
  pen.translate(42, -80);
  pen.rotate(open * 0.22);
  fill(pen, "M0 2C20 0 46 0 66 6C50 14 20 16 0 10Z", inks.sun);
  pen.restore();
  dot(pen, 32, -84, 6.5, inks.water);
  dot(pen, 32, -84, 3.4, inks.ink, 3.4 * blinkAt(time, 4.7));
  dot(pen, 33, -85, 1, inks.paper);
  if (wing) {
    const lift = Math.sin(time * 26) * wing;
    fill(pen, `M12 -60C-8 ${-80 - lift * 60} -46 ${-86 - lift * 74} -70 ${-62 - lift * 76}C-54 ${-44 - lift * 30} -28 -28 0 -32Z`, inks.ink);
  } else fur(pen, "M-28 -30C-32 -62 -10 -92 18 -98C10 -60 0 -30 -10 -10Z", inks.leaf, [-30, -84, 8, -12], 11, () => 2.2, 1.3);
}

export function frog(pen: Pen, inks: Inks, time: number, { croak = 0, hop = 0 }: { croak?: number; hop?: number } = {}) {
  const tall = 1 + hop * 0.25;
  pen.save();
  pen.scale(1 / tall, tall);
  // De frente, com o papo que enche.
  fill(pen, "M-40 0C-52 -14 -44 -34 -28 -34L28 -34C44 -34 52 -14 40 0L26 0L22 -10L-22 -10L-26 0Z", inks.ink);
  fill(pen, "M-32 -12C-40 -44 -22 -58 0 -58C22 -58 40 -44 32 -12C20 0 -20 0 -32 -12Z", inks.leaf);
  dot(pen, 0, -20, 20 + croak * 13, inks.paper, 13 + croak * 13);
  line(pen, "M-24 -38C-12 -31 12 -31 24 -38", inks.ink, 3);
  for (const side of [-1, 1]) {
    dot(pen, side * 20, -56, 11.5, inks.leaf);
    dot(pen, side * 20, -57, 7.5, inks.gold, 7.5 * blinkAt(time, 3.9));
    dot(pen, side * 20, -57, 5.4, inks.ink, 2.2 * blinkAt(time, 3.9));
    line(pen, side > 0 ? "M24 -6L18 4L30 4M24 -6L36 2" : "M-24 -6L-18 4L-30 4M-24 -6L-36 2", inks.ink, 4);
  }
  pen.restore();
}

export function butterfly(pen: Pen, inks: Inks, time: number) {
  const open = 0.18 + Math.abs(Math.sin(time * 7)) * 0.82;
  for (const side of [-1, 1]) {
    pen.save();
    pen.scale(side * open, 1);
    fill(pen, "M0 -2C8 -30 34 -32 36 -18C37 -6 22 2 0 2Z", inks.water);
    fill(pen, "M0 0C18 0 30 10 24 22C16 30 4 18 0 4Z", inks.water);
    line(pen, "M0 -2C8 -30 34 -32 36 -18C37 -6 22 2 0 2M0 0C18 0 30 10 24 22C16 30 4 18 0 4", inks.ink, 3.4);
    dot(pen, 27, -18, 3, inks.paper);
    pen.restore();
  }
  line(pen, "M0 -10L0 14M0 -10C-2 -18 -6 -22 -9 -23M0 -10C2 -18 6 -22 9 -23", inks.ink, 2.6);
}

/** Só o que sai da água: os olhos, a cernelha e a ponta do focinho. */
export function caiman(pen: Pen, inks: Inks, time: number) {
  fill(pen, "M-150 0C-140 -6 -126 -8 -118 -12L-112 -6L-102 -16L-94 -8L-84 -20L-74 -10L-62 -23L-52 -12L-38 -24L-28 -13L-14 -22L-4 -12C10 -13 18 -14 26 -16C30 -30 48 -30 52 -15C72 -11 96 -9 112 -10C118 -17 130 -15 134 -6L136 0Z", inks.ink);
  pen.fillStyle = inks.leaf;
  pen.beginPath();
  for (let at = 0; at < 9; at++) cut(pen, -110 + at * 14, -5 - luck(at) * 3, 0.1, 11, 1.8);
  for (let at = 0; at < 6; at++) cut(pen, 62 + at * 10, -4, 0.05, 8, 1.4);
  pen.fill();
  dot(pen, 40, -19, 6, inks.gold, 6 * blinkAt(time, 6.2));
  dot(pen, 40, -19, 1.7, inks.ink, 5.4 * blinkAt(time, 6.2));
}

const ANT = "M-60 -66C-44 -86 -6 -92 26 -84C44 -80 58 -74 68 -66C88 -58 116 -38 136 -18C138 -14 134 -12 130 -14C108 -26 84 -40 66 -46C52 -42 46 -40 42 -36C10 -30 -34 -34 -56 -44Z";
const TAIL = "M-52 -62C-84 -92 -140 -94 -176 -60C-188 -46 -190 -24 -180 -4C-160 -22 -150 -10 -140 -4C-130 -20 -118 -12 -108 -6C-100 -22 -86 -22 -74 -18C-66 -30 -56 -38 -48 -46Z";
export function anteater(pen: Pen, inks: Inks, time: number, { walk = 0 }: { walk?: number } = {}) {
  const leg = (x: number, phase: number, colour: string) => {
    const swing = Math.sin(walk * 5 + phase) * (walk ? 10 : 0);
    fill(pen, `M${x - 11} -48L${x + 12} -48L${x + 9 + swing} -4L${x + 15 + swing} 0L${x - 7 + swing} 0Z`, colour);
  };
  leg(-34, 2, inks.ink);
  leg(40, 0, inks.ink);
  pen.save();
  pen.translate(-50, -56);
  pen.rotate(Math.sin(time * 1.3) * 0.035);
  pen.translate(50, 56);
  fill(pen, TAIL, inks.ink);
  fur(pen, TAIL, inks.sun, [-190, -92, -50, 0], 15, (x) => 2.2 - (x + 50) * 0.004, 1.9);
  pen.restore();
  leg(-46, 0, inks.ink);
  fill(pen, ANT, inks.ink);
  fur(pen, ANT, inks.sun, [-60, -90, 10, -32], 11, () => 2.95, 1.5);
  // A perna da frente é clara, e a faixa preta com borda branca corta o ombro.
  leg(28, 2, inks.paper);
  line(pen, "M17 -46L19 -6M39 -46L37 -6", inks.ink, 2.4);
  fill(pen, "M58 -66C40 -74 8 -76 -14 -66C2 -62 20 -50 30 -34L50 -38C54 -44 58 -54 58 -66Z", inks.ink);
  line(pen, "M62 -68C40 -77 8 -79 -16 -68M50 -40C34 -52 18 -62 -8 -65", inks.paper, 3);
  fill(pen, "M50 -70C48 -84 62 -86 64 -66Z", inks.ink);
  dot(pen, 78, -56, 2.6, inks.paper, 2.6 * blinkAt(time, 4.1));
  const lick = Math.max(0, Math.sin(time * 2.1)) * 22;
  if (lick > 1) line(pen, `M134 -14L${Math.round(134 + lick)} ${Math.round(-10 + lick * 0.35)}`, inks.sun, 2);
}
/** O filhote vai de carona, e a faixa dele continua a da mãe. */
export function rider(pen: Pen, inks: Inks) {
  fill(pen, "M-46 -80C-40 -100 -8 -104 10 -96C22 -92 34 -86 42 -78C34 -78 24 -80 16 -82C0 -76 -28 -74 -46 -80Z", inks.ink);
  line(pen, "M-20 -92C-8 -90 2 -86 8 -82", inks.paper, 2.4);
  dot(pen, 20, -88, 1.8, inks.paper);
}

/** A cara da onça, de frente, saindo do capim. O centro é o focinho. `wake` abre os olhos. */
export function jaguar(pen: Pen, inks: Inks, time: number, { wake = 1 }: { wake?: number } = {}) {
  const coat = inks.gold;
  // Os ombros.
  fill(pen, "M-156 420C-156 130 -124 62 -70 40L70 40C124 62 156 130 156 420Z", coat);
  rosettes(pen, inks.ink, inks.sun);
  for (const side of [-1, 1]) {
    pen.save();
    pen.scale(side, 1);
    const flick = side > 0 && time % 5.3 < 0.18 ? 0.12 : 0;
    pen.rotate(flick);
    fill(pen, "M50 -78C48 -112 72 -126 92 -112C108 -100 104 -72 90 -56Z", inks.ink);
    fill(pen, "M60 -80C60 -100 74 -108 86 -100C94 -92 92 -76 84 -66Z", inks.paper);
    pen.restore();
  }
  fill(pen, "M0 -92C44 -94 82 -72 94 -34C102 0 86 30 62 48C46 66 24 76 0 76C-24 76 -46 66 -62 48C-86 30 -102 0 -94 -34C-82 -72 -44 -94 0 -92Z", coat);
  // As pintas da testa e das bochechas, iguais dos dois lados, mas não muito.
  for (const side of [-1, 1]) {
    pen.save();
    pen.scale(side, 1);
    for (const [x, y, r, turn] of [[10, -80, 4, 0.2], [9, -66, 4.5, 0.1], [12, -52, 4, 0.3], [26, -78, 5, 0.6], [28, -62, 5, 0.5], [44, -72, 5, 0.8], [46, -56, 5, 0.9], [62, -58, 5, 1], [70, -40, 5, 1.2], [84, -28, 4.5, 1.4], [80, -8, 5, 1.5], [88, 6, 4, 1.6], [72, 10, 5, 1.7], [76, 26, 4.5, 2], [60, 28, 4.5, 2.1], [58, 43, 4, 2.4]] as const) {
      pen.beginPath();
      pen.fillStyle = inks.ink;
      pen.ellipse(x + (side > 0 ? 1.5 : 0), y + (side > 0 ? 2 : 0), r * 0.72, r * 1.35, turn, 0, 7);
      pen.fill();
    }
    // A mancha clara em cima do olho e a linha que desce dele.
    fill(pen, "M22 -34C30 -46 50 -46 60 -32C48 -34 34 -34 22 -34Z", inks.paper);
    fill(pen, "M14 2C10 14 12 22 14 28L8 20C6 10 8 4 14 2Z", inks.ink);
    pen.restore();
  }
  fill(pen, "M0 14C18 6 40 14 48 32C50 52 26 72 0 74C-26 72 -50 52 -48 32C-40 14 -18 6 0 14Z", inks.paper);
  fill(pen, "M-17 8C-10 3 10 3 17 8C14 20 6 26 0 27C-6 26 -14 20 -17 8Z", inks.sun);
  line(pen, "M-17 8C-10 3 10 3 17 8C14 20 6 26 0 27C-6 26 -14 20 -17 8ZM0 27L0 40M0 40C-8 50 -22 50 -32 44M0 40C8 50 22 50 32 44", inks.ink, 3.6);
  for (const side of [-1, 1])
    for (const [x, y] of [[18, 26], [28, 32], [22, 37], [36, 36]]) dot(pen, side * x, y, 1.9, inks.ink);
  const shut = time % 5.6 < 0.9 ? Math.abs(Math.cos(((time % 5.6) / 0.9) * Math.PI)) : 1;
  eyes(pen, inks, wake * shut);
  line(pen, "M-30 30C-62 22 -90 22 -116 30M-30 36C-60 36 -86 42 -108 54M30 30C62 22 90 22 116 30M30 36C60 36 86 42 108 54", inks.paper, 1.8);
}
/** Os dois olhos sozinhos: é o que se vê no escuro antes dela. */
export function eyes(pen: Pen, inks: Inks, open: number, glow = 0) {
  for (const side of [-1, 1]) {
    pen.save();
    pen.translate(side * 40, -18);
    pen.scale(side, 1);
    pen.rotate(-0.16);
    if (!glow) fill(pen, "M-25 7C-15 -14 12 -15 23 -3C14 11 -8 14 -25 7Z", inks.ink);
    const tall = 9.5 * open;
    dot(pen, 1, -1, 13, glow ? inks.gold : inks.leaf, Math.max(0.6, tall));
    if (open > 0.15) {
      dot(pen, 1, -1, 5, inks.ink, Math.min(6, tall));
      dot(pen, -2, -4, 1.9, inks.paper, 1.9 * open);
    }
    pen.restore();
  }
}
const ROSES = [[-112, 130, 15], [-88, 92, 13], [-70, 140, 16], [-46, 100, 13], [-20, 128, 14], [-118, 176, 15], [-78, 184, 15], [-34, 170, 15], [14, 104, 12], [24, 150, 15], [52, 112, 14], [84, 96, 13], [70, 156, 16], [110, 134, 14], [114, 178, 15], [60, 192, 14], [12, 190, 13], [-130, 222, 15], [-88, 234, 16], [-44, 216, 15], [-6, 236, 15], [38, 230, 15], [88, 238, 16], [132, 222, 14]] as const;
/** Cada roseta é um anel quebrado com uma pinta no meio: é o que separa a onça do leopardo. */
function rosettes(pen: Pen, ink: string, inside: string) {
  ROSES.forEach(([x, y, r], at) => {
    pen.globalAlpha *= 0.5;
    dot(pen, x, y, r * 0.8, inside);
    pen.globalAlpha *= 2;
    pen.strokeStyle = ink;
    pen.lineWidth = r * 0.42;
    pen.lineCap = "round";
    for (let part = 0; part < 4; part++) {
      const from = part * 1.57 + luck(at + part * 0.1) * 0.7;
      pen.beginPath();
      pen.arc(x, y, r, from, from + 0.75 + luck(at * 3 + part) * 0.35);
      pen.stroke();
    }
    dot(pen, x + 1, y, r * 0.2, ink);
  });
}
