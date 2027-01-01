/** A mesa de exemplo, desenhada aqui: serve para quem não tem câmera, e já mostra a ideia antes de alguém ligar a sua. */
type C = CanvasRenderingContext2D;
/** Um objeto da mesa: o lugar do rosto, o tamanho dele, e a caixa em que um toque conta como nele. */
export type Thing = { name: string; x: number; y: number; s: number; box: [left: number, top: number, right: number, low: number]; nature: number; /** De fina a grossa, de 0 a 1. */ voice: number };

const TAU = Math.PI * 2;
/** Pinta um volume: a luz vem da esquerda, e a borda da direita devolve um pouco da mesa. */
function round(c: C, path: Path2D, [light, mid, dark]: readonly [string, string, string], left: number, right: number) {
  const fill = c.createLinearGradient(left, 0, right, 0);
  fill.addColorStop(0, mid);
  fill.addColorStop(0.24, light);
  fill.addColorStop(0.55, mid);
  fill.addColorStop(0.9, dark);
  fill.addColorStop(1, mid);
  c.fillStyle = fill;
  c.fill(path);
}
function gloss(c: C, x: number, y: number, w: number, h: number, alpha: number, turn = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  const shine = c.createLinearGradient(0, -h / 2, 0, h / 2);
  shine.addColorStop(0, `rgba(255,255,255,${alpha})`);
  shine.addColorStop(1, `rgba(255,255,255,${alpha * 0.15})`);
  c.fillStyle = shine;
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, w / 2);
  c.fill();
  c.restore();
}
/** O escuro embaixo e em cima, por dentro do objeto. */
function depth(c: C, path: Path2D, top: number) {
  c.save();
  c.clip(path);
  const fall = c.createLinearGradient(0, top, 0, 0);
  fall.addColorStop(0, "rgba(255,240,220,0.1)");
  fall.addColorStop(0.6, "rgba(40,10,20,0)");
  fall.addColorStop(1, "rgba(40,10,20,0.32)");
  c.fillStyle = fall;
  c.fillRect(-2, top, 4, -top + 0.1);
  c.restore();
}

function mug(c: C) {
  c.lineCap = "round";
  for (const [width, tint] of [[0.15, "#8e2117"], [0.11, "#cf4230"], [0.03, "#f08a74"]] as const) {
    c.strokeStyle = tint;
    c.lineWidth = width;
    c.beginPath();
    c.ellipse(0.47, -0.52, 0.2, 0.27, 0, -1.5, 1.6);
    c.stroke();
  }
  const body = new Path2D("M-.47-.96C-.47-.5-.46-.2-.42-.1-.39-.02-.3 0-.2 0H.2C.3 0 .39-.02.42-.1.46-.2.47-.5.47-.96Z");
  round(c, body, ["#f0664e", "#dc4631", "#96251b"], -0.47, 0.47);
  depth(c, body, -1);
  c.fillStyle = "#f4755e";
  c.beginPath();
  c.ellipse(0, -0.96, 0.47, 0.1, 0, 0, TAU);
  c.fill();
  c.fillStyle = "#7d1f16";
  c.beginPath();
  c.ellipse(0, -0.955, 0.425, 0.078, 0, 0, TAU);
  c.fill();
  c.fillStyle = "#3a1a10";
  c.beginPath();
  c.ellipse(0.01, -0.935, 0.39, 0.055, 0, 0, TAU);
  c.fill();
  gloss(c, -0.36, -0.5, 0.045, 0.56, 0.5);
}

function kettle(c: C) {
  c.lineCap = "round";
  // A alça e o bico ficam atrás do corpo.
  for (const [width, tint] of [[0.09, "#2a1a14"], [0.055, "#8a5433"], [0.014, "#d9a273"]] as const) {
    c.strokeStyle = tint;
    c.lineWidth = width;
    c.beginPath();
    c.ellipse(0, -0.68, 0.4, 0.3, 0, Math.PI * 1.04, Math.PI * 1.96);
    c.stroke();
  }
  const spout = new Path2D("M-.42-.24C-.66-.3-.64-.56-.8-.66L-.7-.74C-.52-.66-.5-.52-.36-.46Z");
  round(c, spout, ["#7db3d8", "#3f83b8", "#1f4f7d"], -0.8, -0.3);
  const body = new Path2D("M-.3-.66C-.52-.6-.6-.4-.58-.2-.57-.06-.46 0-.3 0H.3C.46 0 .57-.06.58-.2.6-.4.52-.6.3-.66Z");
  round(c, body, ["#8cc0e2", "#4489bf", "#1d4a78"], -0.58, 0.58);
  depth(c, body, -0.68);
  const lid = new Path2D("M-.31-.655C-.28-.75-.14-.79 0-.79.14-.79.28-.75.31-.655.2-.62-.2-.62-.31-.655Z");
  round(c, lid, ["#9dcbe8", "#5496c8", "#2a5c8d"], -0.3, 0.3);
  c.fillStyle = "#2a1a14";
  c.beginPath();
  c.arc(0, -0.82, 0.05, 0, TAU);
  c.fill();
  gloss(c, -0.43, -0.36, 0.05, 0.26, 0.55, 0.2);
  // O esmalte lascado de quem já foi muito usada.
  c.fillStyle = "#1c2b3c";
  for (const [x, y, r] of [[0.42, -0.1, 0.018], [0.46, -0.13, 0.01], [-0.2, -0.03, 0.014]] as const) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
}

function boot(c: C) {
  const body = new Path2D("M-.36-.95C-.35-.6-.42-.3-.4-.07H.68C.72-.24.6-.36.44-.41.3-.46.24-.56.24-.7L.25-.95Z");
  round(c, body, ["#ffdc6b", "#f6b91f", "#b9760a"], -0.42, 0.66);
  depth(c, body, -1);
  const band = new Path2D("M-.385-.95-.37-.8H.255L.27-.95Z");
  round(c, band, ["#ffe48a", "#fbc53a", "#c2820f"], -0.38, 0.27);
  c.fillStyle = "#5b3a07";
  c.beginPath();
  c.ellipse(-0.057, -0.95, 0.325, 0.062, 0, 0, TAU);
  c.fill();
  c.fillStyle = "#33200a";
  c.beginPath();
  c.ellipse(-0.05, -0.938, 0.285, 0.045, 0, 0, TAU);
  c.fill();
  c.fillStyle = "#4a2c16";
  c.beginPath();
  c.roundRect(-0.43, -0.09, 1.14, 0.09, [0.02, 0.05, 0.03, 0.03]);
  c.fill();
  c.fillStyle = "#6b4526";
  c.fillRect(-0.42, -0.088, 1.1, 0.014);
  gloss(c, -0.29, -0.56, 0.04, 0.38, 0.6, 0.06);
  gloss(c, 0.5, -0.31, 0.03, 0.17, 0.6, -1.1);
}

function plant(c: C) {
  // Folhas altas: é o cabelo dele.
  const leaves = [[-0.2, -0.5, -0.34, -0.9, 0.055], [0.2, -0.5, 0.36, -0.86, 0.055], [-0.12, -0.5, -0.17, -1.02, 0.06], [0.13, -0.5, 0.19, -0.98, 0.06], [0.01, -0.5, 0.02, -1.1, 0.066], [-0.06, -0.48, -0.27, -0.7, 0.05], [0.08, -0.48, 0.3, -0.68, 0.05]] as const;
  for (const [x, y, tx, ty, w] of leaves) {
    const [dx, dy] = [tx - x, ty - y];
    const far = Math.hypot(dx, dy);
    const [nx, ny] = [(-dy / far) * w, (dx / far) * w];
    const leaf = new Path2D();
    leaf.moveTo(x - nx * 0.7, y - ny * 0.7);
    leaf.bezierCurveTo(x + dx * 0.4 - nx * 1.25, y + dy * 0.4 - ny * 1.25, x + dx * 0.8 - nx, y + dy * 0.8 - ny, tx, ty);
    leaf.bezierCurveTo(x + dx * 0.8 + nx, y + dy * 0.8 + ny, x + dx * 0.4 + nx * 1.25, y + dy * 0.4 + ny * 1.25, x + nx * 0.7, y + ny * 0.7);
    leaf.closePath();
    round(c, leaf, ["#6fb565", "#3a8550", "#1b5138"], x + dx * 0.5 - 0.09, x + dx * 0.5 + 0.09);
    c.save();
    c.clip(leaf);
    c.strokeStyle = "rgba(20,60,40,0.4)";
    c.lineWidth = 0.014;
    for (let at = 0.1; at < 1; at += 0.11) {
      c.beginPath();
      c.moveTo(x + dx * at - 0.1, y + dy * at + 0.02);
      c.quadraticCurveTo(x + dx * at, y + dy * at - 0.02, x + dx * at + 0.1, y + dy * at + 0.03);
      c.stroke();
    }
    c.restore();
    c.strokeStyle = "#d9d77a";
    c.lineWidth = 0.011;
    c.stroke(leaf);
  }
  const body = new Path2D("M-.29-.42-.23-.05C-.22-.01-.2 0-.17 0H.17C.2 0 .22-.01.23-.05L.29-.42Z");
  round(c, body, ["#e99a72", "#cf7148", "#86391f"], -0.29, 0.29);
  depth(c, body, -0.44);
  const rim = new Path2D();
  rim.roundRect(-0.325, -0.53, 0.65, 0.125, 0.025);
  round(c, rim, ["#f2a882", "#da7c52", "#934225"], -0.32, 0.32);
  c.fillStyle = "rgba(60,15,10,0.3)";
  c.fillRect(-0.285, -0.405, 0.57, 0.018);
}

function pear(c: C) {
  c.strokeStyle = "#4b2e17";
  c.lineCap = "round";
  c.lineWidth = 0.035;
  c.beginPath();
  c.moveTo(0, -0.9);
  c.quadraticCurveTo(0.01, -1, 0.07, -1.05);
  c.stroke();
  const leaf = new Path2D("M.03-.97C.14-1.12.3-1.08.38-.98.24-.92.12-.9.03-.97Z");
  round(c, leaf, ["#86c46a", "#4b964f", "#24603a"], 0.03, 0.38);
  const body = new Path2D("M0-.93C.13-.93.17-.8.19-.68.22-.55.4-.46.4-.24.4-.06.24 0 0 0-.24 0-.4-.06-.4-.24-.4-.46-.22-.55-.19-.68-.17-.8-.13-.93 0-.93Z");
  round(c, body, ["#e6e07a", "#b9c143", "#6d7f22"], -0.4, 0.4);
  depth(c, body, -0.95);
  c.save();
  c.clip(body);
  const blush = c.createRadialGradient(0.24, -0.3, 0.02, 0.24, -0.3, 0.3);
  blush.addColorStop(0, "rgba(220,90,50,0.5)");
  blush.addColorStop(1, "rgba(220,90,50,0)");
  c.fillStyle = blush;
  c.fillRect(-0.5, -1, 1, 1);
  c.fillStyle = "rgba(90,80,20,0.45)";
  for (let at = 0; at < 70; at++) {
    c.beginPath();
    c.arc(Math.sin(at * 12.9) * 0.38, -0.03 - ((at * 0.618) % 1) * 0.86, 0.005 + (at % 3) * 0.002, 0, TAU);
    c.fill();
  }
  c.restore();
  gloss(c, -0.25, -0.33, 0.05, 0.2, 0.5, 0.3);
}

/** O desenho de cada um, a altura em partes da cena, quanto ocupa de cada lado, e onde fica o rosto. */
const MADE = {
  plant: { draw: plant, tall: 0.6, left: 0.36, right: 0.36, face: [0, -0.27, 0.18], nature: 2, voice: 0.9 },
  mug: { draw: mug, tall: 0.3, left: 0.47, right: 0.7, face: [0, -0.56, 0.31], nature: 0, voice: 0.3 },
  kettle: { draw: kettle, tall: 0.37, left: 0.8, right: 0.58, face: [0.02, -0.42, 0.27], nature: 1, voice: 0.68 },
  boot: { draw: boot, tall: 0.4, left: 0.43, right: 0.71, face: [-0.05, -0.53, 0.195], nature: 3, voice: 0.5 },
  pear: { draw: pear, tall: 0.26, left: 0.4, right: 0.4, face: [0, -0.33, 0.235], nature: 4, voice: 0 },
} as const;
type Name = keyof typeof MADE;
/** Largo, todos ficam na mesa. Alto, uns vão para a prateleira. */
const WIDE: readonly Name[][] = [["plant", "mug", "kettle", "boot", "pear"]];
const TALL: readonly Name[][] = [["mug", "kettle"], ["plant", "pear", "boot"]];

export function setTable(w: number, h: number, low: number, dark: boolean, scale: number) {
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(w * scale), height: Math.round(h * scale) });
  const c = canvas.getContext("2d")!;
  c.scale(canvas.width / w, canvas.height / h);
  const rows = w > h * 1.05 ? WIDE : TALL;
  const long = (row: readonly Name[]) => row.reduce((sum, name) => sum + (MADE[name].left + MADE[name].right) * MADE[name].tall + 0.055, 0.02);
  const unit = Math.min(w / Math.max(...rows.map(long)), ((low - 70) / rows.length) * (rows.length > 1 ? 1.62 : 1.5), h * 0.95);
  const ground = low - Math.max(14, unit * 0.03);
  const edge = ground - unit * 0.075;

  const wall = c.createLinearGradient(0, 0, w * 0.5, edge);
  for (const [at, tint] of (dark ? [[0, "#2b2450"], [1, "#171533"]] : [[0, "#a9d9cd"], [1, "#7fbfb3"]]) as [number, string][]) wall.addColorStop(at, tint);
  c.fillStyle = wall;
  c.fillRect(0, 0, w, h);
  // De dia, a janela bate na parede. De noite, um abajur fora da cena.
  if (dark) {
    const lamp = c.createRadialGradient(w * 0.3, edge * 0.25, 0, w * 0.3, edge * 0.25, Math.max(w * 0.55, h * 0.5));
    lamp.addColorStop(0, "rgba(255,178,92,0.5)");
    lamp.addColorStop(0.5, "rgba(230,110,90,0.18)");
    lamp.addColorStop(1, "rgba(230,110,90,0)");
    c.fillStyle = lamp;
    c.fillRect(0, 0, w, h);
  } else {
    c.save();
    c.fillStyle = "rgba(255,250,222,0.42)";
    c.filter = `blur(${unit * 0.008}px)`;
    c.transform(1, 0, -0.42, 1, w * 0.42, 0);
    const [pw, ph] = [unit * 0.27, edge * 0.36];
    for (const [col, row] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) c.fillRect(col * (pw + unit * 0.03), edge * 0.06 + row * (ph + unit * 0.03), pw, ph);
    c.restore();
  }

  const wood = c.createLinearGradient(0, edge, 0, h);
  for (const [at, tint] of (dark ? [[0, "#7a4a3c"], [0.3, "#4c2b2c"], [1, "#2a1a25"]] : [[0, "#fbe6c4"], [0.35, "#f3d3a6"], [1, "#e9c18c"]]) as [number, string][]) wood.addColorStop(at, tint);
  c.fillStyle = wood;
  c.fillRect(0, edge, w, h - edge);
  c.fillStyle = dark ? "rgba(0,0,0,0.25)" : "rgba(120,60,30,0.16)";
  c.fillRect(0, edge - 2, w, 3);

  const things: Thing[] = [];
  rows.forEach((row, at) => {
    const last = at === rows.length - 1;
    const base = last ? ground : 70 + (ground - 70) * 0.43;
    if (!last) {
      // A prateleira.
      c.fillStyle = dark ? "rgba(0,0,0,0.3)" : "rgba(40,80,80,0.22)";
      c.fillRect(0, base + unit * 0.045, w, unit * 0.05);
      const plank = c.createLinearGradient(0, base - unit * 0.02, 0, base + unit * 0.045);
      for (const [stop, tint] of (dark ? [[0, "#8a5644"], [0.5, "#6a3d36"], [1, "#452529"]] : [[0, "#ffedcf"], [0.5, "#f0cf9f"], [1, "#d3a670"]]) as [number, string][]) plank.addColorStop(stop, tint);
      c.fillStyle = plank;
      c.fillRect(0, base - unit * 0.02, w, unit * 0.065);
    }
    const spare = (w - long(row) * unit) / (row.length + 1);
    let x = spare + unit * 0.03;
    row.forEach((name, place) => {
      const { draw, tall, left, right, face, nature, voice } = MADE[name];
      const size = tall * unit;
      x += left * size;
      const y = base + (last ? (place % 2 ? unit * 0.022 : 0) : 0);
      c.save();
      c.translate(x, y);
      c.save();
      c.filter = `blur(${size * 0.035}px)`;
      c.fillStyle = dark ? "rgba(10,2,16,0.62)" : "rgba(110,50,30,0.36)";
      c.beginPath();
      c.ellipse(size * 0.14, 0, size * (left + right) * 0.48, size * 0.055, 0, 0, TAU);
      c.fill();
      c.restore();
      c.scale(size, size);
      draw(c);
      c.restore();
      things.push({ name, x: x + face[0] * size, y: y + face[1] * size, s: face[2] * size, nature, voice, box: [x - left * size, y - size * 1.05, x + right * size, y] });
      x += right * size + spare + unit * 0.055;
    });
  });

  if (dark) {
    // A noite por cima de tudo, menos onde o abajur alcança.
    const night = c.createRadialGradient(w * 0.34, edge * 0.5, unit * 0.1, w * 0.34, edge * 0.5, Math.max(w, h) * 0.75);
    night.addColorStop(0, "rgba(255,190,130,0.0)");
    night.addColorStop(1, "rgba(22,14,48,0.5)");
    c.fillStyle = night;
    c.fillRect(0, 0, w, h);
  }
  return { canvas, things };
}
