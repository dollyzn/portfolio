import type { Being } from "./being";

/** A pele: a cor do próprio objeto em volta do rosto, clara e escura. */
export type Skin = { base: string; dark: string; deep: string; light: string };
type C = CanvasRenderingContext2D;

const IRIS = [["#8a5a2b", "#4e2c10"], ["#5f7a3a", "#2f4018"], ["#4f7f95", "#21404f"], ["#3f8a7a", "#14473e"], ["#8b6fb0", "#43305f"]] as const;
const mix = (from: readonly number[], to: readonly number[], by: number) => from.map((value, at) => Math.round(value + (to[at] - value) * by));
const rgb = (tint: readonly number[], alpha = 1) => `rgba(${tint.join(",")},${alpha})`;

export function skinOf(tint: readonly number[]): Skin {
  return { base: rgb(tint), dark: rgb(mix(tint, [22, 10, 16], 0.5)), deep: rgb(mix(tint, [18, 6, 12], 0.78)), light: rgb(mix(tint, [255, 250, 240], 0.5)) };
}

/**
 * Um olho aberto na superfície do objeto. A pálpebra não é desenhada: ela é o próprio objeto,
 * que aparece de volta quando o olho fecha. Só o volume, a dobra e a sombra são pintados.
 */
function eye(c: C, r: number, { face, nature }: Being, skin: Skin, side: -1 | 1) {
  const upper = -Math.max(-0.9, face.lid * 2 - 1) * r;
  const lower = (1 - Math.max(0, face.low) * 1.5) * r;
  const shut = lower - upper < r * 0.14;
  // O volume da bola por baixo da pele.
  const bulge = c.createRadialGradient(-r * 0.3, -r * 0.5, r * 0.1, 0, 0, r * 1.32);
  bulge.addColorStop(0, skin.light.replace(",1)", ",0.34)"));
  bulge.addColorStop(0.62, skin.light.replace(",1)", ",0.06)"));
  bulge.addColorStop(0.8, skin.deep.replace(",1)", ",0.26)"));
  bulge.addColorStop(1, skin.deep.replace(",1)", ",0)"));
  c.fillStyle = bulge;
  c.beginPath();
  c.ellipse(0, r * 0.05, r * 1.32, r * 1.32, 0, 0, 7);
  c.fill();
  c.lineCap = "round";
  c.strokeStyle = skin.deep;
  if (shut) {
    c.lineWidth = r * 0.13;
    c.beginPath();
    c.ellipse(0, 0, r * 0.98, Math.max(0.1, lower * 0.8), 0, 0.12, Math.PI - 0.12);
    c.stroke();
    return;
  }
  const slot = new Path2D();
  slot.ellipse(0, 0, r, Math.abs(upper), 0, Math.PI, upper < 0 ? Math.PI * 2 : 0, upper > 0);
  slot.ellipse(0, 0, r, Math.abs(lower), 0, 0, Math.PI);
  slot.closePath();
  c.save();
  c.clip(slot);
  const white = c.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.2, 0, 0, r * 1.15);
  white.addColorStop(0, "#fffdf6");
  white.addColorStop(0.7, "#f2ebe0");
  white.addColorStop(1, "#b9aba6");
  c.fillStyle = white;
  c.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);

  const spin = face.dizzy ? performance.now() / 140 : 0;
  // Os dois olhos se cruzam um pouco: olham para alguém, e não para o infinito.
  const x = (face.gaze[0] * 0.5 - side * 0.07) * r + Math.cos(spin + side) * r * 0.34 * face.dizzy;
  const y = face.gaze[1] * 0.46 * r + Math.sin(spin + side) * r * 0.34 * face.dizzy;
  const [clear, ring] = IRIS[nature.iris];
  const iris = r * 0.54;
  const tone = c.createRadialGradient(x, y + iris * 0.35, iris * 0.1, x, y, iris);
  tone.addColorStop(0, clear);
  tone.addColorStop(0.72, clear);
  tone.addColorStop(1, ring);
  c.fillStyle = tone;
  c.beginPath();
  c.arc(x, y, iris, 0, 7);
  c.fill();
  c.strokeStyle = ring;
  c.lineWidth = r * 0.012;
  c.globalAlpha = 0.5;
  for (let at = 0; at < 22; at++) {
    const turn = (at / 22) * Math.PI * 2 + at * at;
    c.beginPath();
    c.moveTo(x + Math.cos(turn) * iris * 0.5, y + Math.sin(turn) * iris * 0.5);
    c.lineTo(x + Math.cos(turn) * iris * 0.88, y + Math.sin(turn) * iris * 0.88);
    c.stroke();
  }
  c.globalAlpha = 1;
  c.fillStyle = "#0d0709";
  c.beginPath();
  c.arc(x, y, iris * (0.5 + face.wonder * 0.14 - face.dizzy * 0.14), 0, 7);
  c.fill();
  // A sombra da pálpebra sobre o olho, e o brilho da janela.
  const shade = c.createLinearGradient(0, upper, 0, upper + r * 0.62);
  shade.addColorStop(0, "rgba(25,8,16,0.5)");
  shade.addColorStop(1, "rgba(25,8,16,0)");
  c.fillStyle = shade;
  c.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
  c.fillStyle = "rgba(255,255,255,0.95)";
  c.beginPath();
  c.ellipse(x - iris * 0.34, y - iris * 0.4, iris * 0.25, iris * 0.3, -0.4, 0, 7);
  c.ellipse(x + iris * 0.36, y + iris * 0.4, iris * 0.11, iris * 0.11, 0, 0, 7);
  c.fill();
  c.restore();

  c.strokeStyle = skin.deep;
  c.lineWidth = r * 0.06;
  c.stroke(slot);
  // A dobra de cima, mais forte: é ela que dá o olhar.
  c.lineWidth = r * 0.15;
  c.beginPath();
  c.ellipse(0, 0, r, Math.abs(upper), 0, Math.PI, upper < 0 ? Math.PI * 2 : 0, upper > 0);
  c.stroke();
}

function brow(c: C, r: number, { face }: Being, skin: Skin, side: -1 | 1) {
  c.save();
  c.translate(0, -r * (1.28 + face.brow * 1.5));
  c.rotate(-side * face.tilt * -1);
  c.strokeStyle = skin.deep;
  c.lineCap = "round";
  c.lineWidth = r * 0.24;
  c.beginPath();
  c.moveTo(-r * 0.62, r * 0.08);
  c.quadraticCurveTo(0, -r * 0.2, r * 0.62, r * 0.08);
  c.stroke();
  c.restore();
}

function mouth(c: C, w: number, { face }: Being, skin: Skin) {
  const { open, smile } = face;
  const half = w * (0.62 + face.wide * 0.34 - open * 0.1 + Math.max(0, smile) * 0.1);
  const corner = -smile * w * 0.2 * (1 - open * 0.4);
  const drop = open * w * 0.92;
  c.lineJoin = c.lineCap = "round";
  const top = smile * w * 0.1;
  if (open < 0.05) {
    c.strokeStyle = skin.deep;
    c.lineWidth = w * 0.11;
    c.beginPath();
    c.moveTo(-half, corner);
    c.quadraticCurveTo(0, corner * -1.25, half, corner);
    c.stroke();
    // A luz no lábio de baixo.
    c.strokeStyle = skin.light.replace(",1)", ",0.35)");
    c.lineWidth = w * 0.05;
    c.beginPath();
    c.moveTo(-half * 0.55, corner * -0.35 + w * 0.13);
    c.quadraticCurveTo(0, corner * -1.1 + w * 0.13, half * 0.55, corner * -0.35 + w * 0.13);
    c.stroke();
    return;
  }
  const lips = new Path2D();
  lips.moveTo(-half, corner);
  lips.bezierCurveTo(-half * 0.5, top - w * 0.04, half * 0.5, top - w * 0.04, half, corner);
  lips.bezierCurveTo(half * 0.92, corner + drop * 1.2 + w * 0.05, -half * 0.92, corner + drop * 1.2 + w * 0.05, -half, corner);
  lips.closePath();
  c.save();
  c.clip(lips);
  const inside = c.createLinearGradient(0, 0, 0, drop);
  inside.addColorStop(0, "#1d060c");
  inside.addColorStop(1, "#571420");
  c.fillStyle = inside;
  c.fillRect(-w * 1.3, -w, w * 2.6, w * 3);
  c.fillStyle = "#e0606a";
  c.beginPath();
  c.ellipse(0, drop * 1.02 + w * 0.12, half * 0.62, drop * 0.5, 0, 0, 7);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.22)";
  c.beginPath();
  c.ellipse(-half * 0.16, drop * 0.8 + w * 0.06, half * 0.22, drop * 0.1, -0.1, 0, 7);
  c.fill();
  // Os dentes de cima, presos no lábio.
  c.fillStyle = "#fff8ea";
  c.beginPath();
  c.moveTo(-half * 0.72, -w);
  c.lineTo(half * 0.72, -w);
  c.lineTo(half * 0.66, top + w * 0.11);
  c.quadraticCurveTo(0, top + w * 0.2, -half * 0.66, top + w * 0.11);
  c.closePath();
  c.fill();
  c.restore();
  c.strokeStyle = skin.deep;
  c.lineWidth = w * 0.1;
  c.stroke(lips);
}

/** O rosto inteiro, com o desenho já no lugar, no giro e no tamanho do objeto: uma unidade é um rosto. */
export function drawFace(c: C, being: Being, skin: Skin) {
  const { face, parts, nature } = being;
  if (face.grow < 0.02) return;
  c.save();
  // As peças andam junto com o objeto que dobra.
  const foot = 1.9;
  const sway = (x: number, y: number): [number, number] => [x * (1 - face.squash * 0.8) + face.lean * (foot - y), y + (y - foot) * face.squash];
  const r = 0.37 * nature.eye * face.grow;
  for (const side of [-1, 1] as const) {
    const [x, y] = parts[side < 0 ? "left" : "right"];
    c.save();
    c.translate(...sway(x * nature.gap, y));
    c.rotate(-face.lean * 0.6);
    eye(c, r, being, skin, side);
    brow(c, r, being, skin, side);
    c.restore();
  }
  c.save();
  c.translate(...sway(...parts.mouth));
  c.rotate(-face.lean * 0.6);
  mouth(c, 0.5 * nature.mouth * face.grow, being, skin);
  c.restore();
  c.restore();
}
