/** A ladeira de casas: o fundo, pintado uma vez por tamanho e por tema. */
type Ink = CanvasRenderingContext2D;
export type Paint = {
  skyHigh: string; skyLow: string; haze: string; cloud: string; hills: [string, string]; walls: string[]; roof: string; roofShade: string; trim: string; glass: string; lit: string; shadow: string; leaf: string; leafLight: string; bloom: string;
  /** O prédio da frente, a janela dele e a minha parede. */
  front: string; frontShade: string; shutter: string; room: string; sill: string; wall: string; string: string; night: number;
};
export const PAINTS: Record<"light" | "dark", Paint> = {
  light: { skyHigh: "#5cc0c7", skyLow: "#fdf1cf", haze: "#dff0dd", cloud: "#fffaf0", hills: ["#8cc7ae", "#5fab8b"], walls: ["#ffd25e", "#f7f0e0", "#f48f72", "#7fc4d8", "#f6b7b0", "#a9cf8e", "#ef6f5b", "#ffe9b8"], roof: "#c9573a", roofShade: "#9f3f2c", trim: "#fffaf0", glass: "#2c5a68", lit: "#2c5a68", shadow: "rgba(36,44,92,.22)", leaf: "#2b7a55", leafLight: "#58ab6c", bloom: "#e83f7c", front: "#ff8a5c", frontShade: "#e26a45", shutter: "#1f6f86", room: "#3c2440", sill: "#fff6e2", wall: "#1c6a76", string: "#fffdf2", night: 0 },
  dark: { skyHigh: "#071a22", skyLow: "#1d5356", haze: "#16393f", cloud: "#1b444a", hills: ["#12363a", "#0c282d"], walls: ["#5b4a3a", "#4d5558", "#5e3438", "#24505e", "#5c3f49", "#34503f", "#62302f", "#5c523f"], roof: "#3a2024", roofShade: "#27151b", trim: "#7f8b86", glass: "#0b1a20", lit: "#ffc35c", shadow: "rgba(2,8,16,.45)", leaf: "#0e3a30", leafLight: "#1c5a45", bloom: "#a72f60", front: "#8a3b33", frontShade: "#642a2a", shutter: "#123f4d", room: "#f0a244", sill: "#8fa39a", wall: "#0c2b31", string: "#fff2cf", night: 0.3 },
};

export type Plan = { width: number; height: number; /** Onde começa a minha parede. */ foot: number; /** A janela do outro lado: canto, tamanho, e o parapeito em `y + tall`. */ there: { x: number; y: number; wide: number; tall: number }; near: { x: number; y: number; radius: number }; reach: number; small: boolean };

export function planOf(width: number, height: number, foot: number): Plan {
  const small = width < 700;
  const room = Math.max(120, foot - (small ? 50 : 0));
  const tall = Math.min(small ? room * 0.48 : foot * 0.44, width * 0.3);
  const wide = tall * 0.92;
  const there = { x: small ? width - wide - 26 : width * 0.66, y: small ? Math.min(70, foot * 0.26) : Math.max(70, foot * 0.15), wide, tall };
  const radius = Math.min(small ? room * 0.145 : 92, foot * 0.155, width * 0.13);
  return { width, height, foot, there, near: { x: width * (small ? 0.3 : 0.37), y: foot - radius * (small ? 1.5 : 1.75), radius }, reach: Math.min(radius * (small ? 0.95 : 1.5), width * 0.2), small };
}

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const mix = (one: string, two: string, part: number) => {
  const read = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [a, b] = [read(one), read(two)];
  return `rgb(${a.map((value, at) => Math.round(value + (b[at] - value) * part)).join(",")})`;
};

function house(c: Ink, p: Paint, random: () => number, x: number, y: number, w: number, h: number, far: number) {
  const tone = (hex: string) => mix(hex, p.haze, far);
  const wall = p.walls[Math.floor(random() * p.walls.length)];
  c.fillStyle = tone(wall);
  c.fillRect(x, y - h, w, h + 400);
  c.fillStyle = p.shadow;
  c.globalAlpha = 0.6 * (1 - far);
  c.fillRect(x + w * 0.8, y - h, w * 0.2, h + 400);
  c.globalAlpha = 1;
  const eave = w * 0.07;
  if (random() < 0.68) {
    const rise = h * (0.2 + random() * 0.12);
    c.fillStyle = tone(p.roof);
    c.beginPath();
    c.moveTo(x - eave, y - h);
    c.lineTo(x + w * 0.16, y - h - rise);
    c.lineTo(x + w * 0.84, y - h - rise);
    c.lineTo(x + w + eave, y - h);
    c.fill();
    c.strokeStyle = tone(p.roofShade);
    c.lineWidth = Math.max(0.6, w * 0.012);
    for (let tile = 1; tile < 9; tile++) {
      c.beginPath();
      c.moveTo(x - eave + ((w + 2 * eave) * tile) / 9, y - h);
      c.lineTo(x + w * 0.16 + (w * 0.68 * tile) / 9, y - h - rise);
      c.stroke();
    }
  } else {
    c.fillStyle = tone(p.trim);
    c.fillRect(x - eave * 0.6, y - h - h * 0.05, w + eave * 1.2, h * 0.07);
    if (random() < 0.5) {
      c.fillStyle = tone("#4f8fb0");
      c.fillRect(x + w * 0.56, y - h - h * 0.2, w * 0.24, h * 0.15);
    }
  }
  const across = w > 46 ? 2 + Math.floor(random() * 2) : 2;
  const [ww, wh] = [(w / across) * 0.44, Math.min(h * 0.3, (w / across) * 0.72)];
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < across; col++) {
      const [wx, wy] = [x + ((col + 0.5) * w) / across - ww / 2, y - h * 0.84 + row * wh * 1.7];
      if (wy > y + h) continue;
      c.fillStyle = tone(p.trim);
      c.fillRect(wx - ww * 0.14, wy - ww * 0.14, ww * 1.28, wh + ww * 0.28);
      const warm = random() < 0.42;
      c.fillStyle = warm ? mix(p.lit, p.haze, far * 0.35) : tone(p.glass);
      c.fillRect(wx, wy, ww, wh);
      c.fillStyle = tone(p.trim);
      c.fillRect(wx + ww * 0.46, wy, ww * 0.08, wh);
      if (w > 60 && random() < 0.35) {
        c.fillStyle = tone(p.shutter);
        c.fillRect(wx - ww * 0.55, wy, ww * 0.4, wh);
        c.fillRect(wx + ww * 1.15, wy, ww * 0.4, wh);
      }
    }
}

export function leaves(c: Ink, p: Paint, x: number, y: number, size: number, seed: number, bloom = false) {
  const random = seeded(seed);
  for (let at = 0; at < 26; at++) {
    const [angle, long] = [-Math.PI * (0.06 + random() * 0.88), size * (0.45 + random() * 0.55)];
    const [tx, ty] = [x + Math.cos(angle) * long, y + Math.sin(angle) * long * 0.9];
    c.fillStyle = at & 1 ? p.leaf : p.leafLight;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo((x + tx) / 2 - size * 0.13, (y + ty) / 2 - size * 0.1, tx, ty);
    c.quadraticCurveTo((x + tx) / 2 + size * 0.11, (y + ty) / 2 + size * 0.06, x, y);
    c.fill();
  }
  if (!bloom) return;
  for (let at = 0; at < 15; at++) {
    const [angle, long] = [-Math.PI * random(), size * (0.3 + random() * 0.6)];
    c.fillStyle = at % 4 ? p.bloom : "#fff2d8";
    c.beginPath();
    c.arc(x + Math.cos(angle) * long, y + Math.sin(angle) * long * 0.85, size * (0.05 + random() * 0.04), 0, 7);
    c.fill();
  }
}

function pot(c: Ink, p: Paint, x: number, y: number, size: number) {
  c.fillStyle = mix(p.roof, "#000000", p.night);
  c.beginPath();
  c.moveTo(x - size * 0.3, y - size * 0.5);
  c.lineTo(x + size * 0.3, y - size * 0.5);
  c.lineTo(x + size * 0.22, y);
  c.lineTo(x - size * 0.22, y);
  c.fill();
  c.fillRect(x - size * 0.35, y - size * 0.6, size * 0.7, size * 0.15);
}

/** O prédio da frente, com a janela aberta onde mora a outra lata. */
function front(c: Ink, p: Paint, { width, foot, there }: Plan) {
  const { x, y, wide, tall } = there;
  const left = x - wide * 0.62;
  const roof = y - tall * 0.34;
  const coat = c.createLinearGradient(left, 0, width, foot);
  coat.addColorStop(0, p.front);
  coat.addColorStop(1, p.frontShade);
  c.fillStyle = coat;
  c.fillRect(left, roof, width - left + 2, foot - roof + 20);
  // A parede de lado, na sombra, dá o volume.
  c.fillStyle = mix(p.frontShade, "#2a1c4a", 0.35);
  c.beginPath();
  c.moveTo(left, roof);
  c.lineTo(left - wide * 0.16, roof + tall * 0.1);
  c.lineTo(left - wide * 0.16, foot + 20);
  c.lineTo(left, foot + 20);
  c.fill();
  const random = seeded(77);
  for (let mark = 0; mark < 90; mark++) {
    c.fillStyle = mark & 1 ? "rgba(255,255,255,.06)" : "rgba(60,20,40,.05)";
    c.fillRect(left + random() * (width - left), roof + random() * (foot - roof), 10 + random() * wide * 0.3, 1.5 + random() * 3);
  }
  c.fillStyle = p.shadow;
  c.fillRect(left, roof, width - left, tall * 0.075);
  c.fillStyle = p.trim;
  c.fillRect(left - wide * 0.05, roof - tall * 0.045, width - left + wide, tall * 0.085);
  for (let tooth = left; tooth < width; tooth += wide * 0.11) c.fillRect(tooth, roof + tall * 0.04, wide * 0.05, tall * 0.035);
  // Mais janelas, fechadas, acima do parapeito de baixo e ao lado.
  for (const [wx, wy] of [[x + wide * 1.75, y], [x, y + tall * 1.72], [x + wide * 1.75, y + tall * 1.72]]) {
    c.fillStyle = p.trim;
    c.fillRect(wx - wide * 0.06, wy - wide * 0.06, wide * 1.12, tall + wide * 0.12);
    c.fillStyle = p.shutter;
    c.fillRect(wx, wy, wide, tall);
    c.fillStyle = "rgba(0,0,0,.2)";
    for (let slat = 0; slat < 11; slat++) c.fillRect(wx + wide * 0.07, wy + tall * (0.06 + slat * 0.082), wide * 0.86, tall * 0.018);
    c.fillStyle = p.trim;
    c.fillRect(wx + wide * 0.485, wy, wide * 0.03, tall);
  }
  // A janela aberta: sombra, moldura, o cômodo, e as folhas abertas para fora.
  c.fillStyle = p.shadow;
  c.fillRect(x - wide * 0.5, y + tall * 0.03, wide * 2.02, tall);
  c.fillStyle = p.trim;
  c.fillRect(x - wide * 0.07, y - wide * 0.07, wide * 1.14, tall + wide * 0.07);
  const room = c.createLinearGradient(0, y, 0, y + tall);
  room.addColorStop(0, mix(p.room, "#000000", 0.25));
  room.addColorStop(1, mix(p.room, p.front, 0.35));
  c.fillStyle = room;
  c.fillRect(x, y, wide, tall);
  c.fillStyle = mix(p.room, p.night ? "#ffffff" : "#ffd9a0", 0.16);
  c.fillRect(x + wide * 0.62, y + tall * 0.14, wide * 0.22, tall * 0.26);
  c.fillStyle = mix(p.room, p.shutter, 0.6);
  c.fillRect(x + wide * 0.65, y + tall * 0.18, wide * 0.16, tall * 0.18);
  c.fillStyle = "rgba(20,8,30,.28)";
  c.fillRect(x, y, wide, tall * 0.07);
  for (const side of [-1, 1]) {
    const hinge = side < 0 ? x - wide * 0.07 : x + wide * 1.07;
    const out = hinge + side * wide * 0.4;
    c.fillStyle = p.shutter;
    c.beginPath();
    c.moveTo(hinge, y - wide * 0.05);
    c.lineTo(out, y - wide * 0.1);
    c.lineTo(out, y + tall + wide * 0.02);
    c.lineTo(hinge, y + tall - wide * 0.02);
    c.fill();
    c.strokeStyle = "rgba(0,0,0,.24)";
    c.lineWidth = tall * 0.016;
    for (let slat = 0; slat < 11; slat++) {
      const at = y + tall * (0.05 + slat * 0.085);
      c.beginPath();
      c.moveTo(hinge + side * wide * 0.05, at);
      c.lineTo(out - side * wide * 0.05, at - wide * 0.012);
      c.stroke();
    }
  }
}

/** O parapeito da janela, que fica na frente de quem está nela. */
export function ledge(c: Ink, p: Paint, { there: { x, y, wide, tall } }: Plan) {
  const top = y + tall;
  c.fillStyle = p.shadow;
  c.fillRect(x - wide * 0.1, top + tall * 0.07, wide * 1.24, tall * 0.07);
  c.fillStyle = p.trim;
  c.fillRect(x - wide * 0.14, top, wide * 1.28, tall * 0.075);
  c.fillStyle = "rgba(40,20,50,.16)";
  c.fillRect(x - wide * 0.14, top + tall * 0.05, wide * 1.28, tall * 0.025);
}
/** O vaso de flores do parapeito dela. */
export function flowers(c: Ink, p: Paint, { there: { x, y, wide, tall } }: Plan) {
  pot(c, p, x + wide * 0.97, y + tall + 1, tall * 0.2);
  leaves(c, p, x + wide * 0.97, y + tall * 0.9, tall * 0.25, 9, true);
}

export function paintTown(c: Ink, p: Paint, plan: Plan) {
  const { width, height, foot, near, small } = plan;
  const sky = c.createLinearGradient(0, 0, 0, foot * 0.8);
  sky.addColorStop(0, p.skyHigh);
  sky.addColorStop(1, p.skyLow);
  c.fillStyle = sky;
  c.fillRect(0, 0, width, height);
  const random = seeded(41);
  if (p.night) {
    c.fillStyle = "#e9fff2";
    for (let star = 0; star < 90; star++) {
      c.globalAlpha = 0.25 + random() * 0.6;
      c.fillRect(random() * width, random() * foot * 0.42, 1.6, 1.6);
    }
    c.globalAlpha = 1;
  }
  const unit = small ? foot / 620 : Math.min(1.25, foot / 560);
  // Uma nuvem de base reta, como em cartaz.
  for (const [cx, cy, size] of [[0.13, 0.2, 1], [0.45, 0.11, 0.7], [0.3, 0.33, 0.55]]) {
    c.fillStyle = p.cloud;
    c.globalAlpha = 0.9;
    c.beginPath();
    const [x, y, s] = [cx * width, cy * foot + 20, size * 62 * unit];
    for (const [dx, dr] of [[-1.5, 0.5], [-0.7, 0.85], [0.3, 1], [1.2, 0.62], [1.9, 0.36]]) {
      c.moveTo(x + dx * s + dr * s, y);
      c.arc(x + dx * s, y, dr * s, 0, Math.PI, true);
    }
    c.fill();
    c.globalAlpha = 1;
  }
  for (const [at, tone] of p.hills.entries()) {
    c.fillStyle = mix(tone, p.haze, 0.35 - at * 0.3);
    c.beginPath();
    c.moveTo(0, foot);
    for (let x = 0; x <= width; x += 12) c.lineTo(x, foot * (0.44 + at * 0.09) - Math.sin((x / width) * 3.1 + at * 1.9) * foot * 0.09 - Math.sin((x / width) * 9 + at * 4) * foot * 0.018);
    c.lineTo(width, foot);
    c.fill();
  }
  // Quatro fileiras de casas descem a ladeira, da mais longe à mais perto.
  for (let row = 0; row < 5; row++) {
    const far = [0.6, 0.42, 0.26, 0.12, 0][row];
    const size = (38 + row * 19) * unit;
    for (let x = -size * random(); x < width; ) {
      const w = size * (0.85 + random() * 0.75);
      const base = foot * (0.56 + row * 0.115) + Math.cos((x / width) * 3 + row) * foot * 0.03 + (x / width) * foot * 0.035;
      if (random() < 0.12 && row > 0) leaves(c, { ...p, leaf: mix(p.leaf, p.haze, far), leafLight: mix(p.leafLight, p.haze, far) }, x + w / 2, base + size * 0.2, size * 0.95, 1 + Math.floor(random() * 900));
      else house(c, p, random, x, base, w, size * (0.85 + random() * 0.6), far);
      x += w * (random() < 0.2 ? 1.18 : 1.0);
    }
    c.fillStyle = p.haze;
    c.globalAlpha = 0.1;
    c.fillRect(0, foot * 0.4, width, foot);
    c.globalAlpha = 1;
  }
  front(c, p, plan);
  ledge(c, p, plan);
  // A minha parede e o meu parapeito, onde ficam os textos.
  const thick = small ? 16 : 24;
  c.fillStyle = p.wall;
  c.fillRect(0, foot, width, height - foot);
  c.fillStyle = "rgba(0,0,0,.2)";
  c.fillRect(0, foot + thick, width, 7);
  c.fillStyle = p.sill;
  c.fillRect(0, foot - 4, width, thick + 4);
  c.fillStyle = "rgba(40,30,60,.14)";
  c.fillRect(0, foot + thick * 0.55, width, thick * 0.45);
  if (!small) {
    const size = Math.min(150, foot * 0.25);
    pot(c, p, size * 0.55, foot, size * 0.62);
    leaves(c, p, size * 0.55, foot - size * 0.3, size, 5, true);
    if (near.x > size * 3.2) {
      pot(c, p, size * 1.35, foot, size * 0.4);
      leaves(c, p, size * 1.35, foot - size * 0.2, size * 0.5, 15);
    }
  }
}
