import * as T from "three";
import type { Clay } from "./clay";
import { dice, type Seam } from "./fracture";

/** O barro, o esmalte que cobre, o que escorre por cima, o lado de dentro e a tinta do pincel. */
type Glaze = { clay: string; body: string; over: string | null; deep: string; speck: string; ink?: string; brush?: "reeds" | "waves" | "moons"; rough: number };
const GLAZES: readonly Glaze[] = [
  { clay: "#7d5a42", body: "#15383f", over: "#7fb4a6", deep: "#1d4a50", speck: "#0b2226", rough: 0.2 },
  { clay: "#b99a7c", body: "#eef0ea", over: null, deep: "#e4e7e2", speck: "#b9c0c4", ink: "#1f3f8c", brush: "reeds", rough: 0.16 },
  { clay: "#5b3426", body: "#a83f1c", over: "#1b100d", deep: "#33160d", speck: "#50200f", rough: 0.22 },
  { clay: "#8a6a50", body: "#8fb39c", over: null, deep: "#a5c3ae", speck: "#5f8370", ink: "#3f6a58", brush: "waves", rough: 0.18 },
  { clay: "#6b4534", body: "#e6cdbb", over: "#c9573a", deep: "#dcbda8", speck: "#8a4a30", rough: 0.34 },
  { clay: "#4b3a34", body: "#20242b", over: null, deep: "#181b20", speck: "#465061", ink: "#c9d3dc", brush: "moons", rough: 0.24 },
];
export const glazeOf = (seed: number) => GLAZES[(seed * 5 + Math.floor(seed / 6)) % GLAZES.length];

const [WIDE, TALL] = [1024, 768];
const sheetOf = (fill: string) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: WIDE, height: TALL });
  const paint = canvas.getContext("2d")!;
  paint.fillStyle = fill;
  paint.fillRect(0, 0, WIDE, TALL);
  return { canvas, paint };
};

/** O esmalte de um vaso, pintado na folha aberta da parede. As emendas antigas ficam nele, em ouro. */
export function createGlaze(clay: Clay, seed: number) {
  const look = glazeOf(seed);
  const random = dice(seed * 13 + 5);
  const skin = sheetOf(look.clay);
  const metal = sheetOf("#00c000");
  const { paint } = skin;
  const up = (part: number) => TALL * (1 - part);
  /** Uma borda que escorre: gotas compridas de vez em quando, e as duas pontas da folha se encontram. */
  const pour = (edge: number, drip: number, down: boolean) => {
    const waves = Array.from({ length: 7 }, (_, at) => ({ turns: 1 + at * 2 + Math.floor(random() * 2), shift: random() * 7, size: 0.5 / (1 + at * 0.6) }));
    paint.beginPath();
    for (let x = 0; x <= WIDE; x += 4) {
      const sum = waves.reduce((all, { turns, shift, size }) => all + Math.sin((x / WIDE) * Math.PI * 2 * turns + shift) * size, 0);
      paint.lineTo(x, up(edge) + Math.max(-0.3, sum) ** 3 * drip * TALL + sum * drip * TALL * 0.4);
    }
    paint.lineTo(WIDE, down ? TALL : 0);
    paint.lineTo(0, down ? TALL : 0);
    paint.fill();
  };
  const foot = clay.foot / clay.tall;
  paint.fillStyle = look.body;
  pour(foot * 0.72, 0.035, false);
  // Um segundo tom no mesmo esmalte, para a cor não ser chapada.
  for (let at = 0; at < 90; at++) {
    const [x, y, size] = [random() * WIDE, up(foot + random() * (1 - foot)), 40 + random() * 120];
    for (const turn of [-WIDE, 0, WIDE]) {
      const cloud = paint.createRadialGradient(x + turn, y, 0, x + turn, y, size);
      cloud.addColorStop(0, `${at % 2 ? look.speck : look.deep}26`);
      cloud.addColorStop(1, `${look.deep}00`);
      paint.fillStyle = cloud;
      paint.fillRect(x + turn - size, y - size, size * 2, size * 2);
    }
  }
  if (look.over) {
    paint.globalAlpha = 0.35;
    paint.fillStyle = look.over;
    pour(0.56, 0.16, false);
    paint.globalAlpha = 1;
    pour(0.62, 0.16, false);
  }
  if (look.brush && look.ink) {
    paint.strokeStyle = paint.fillStyle = look.ink;
    paint.lineCap = "round";
    const wrap = (draw: () => void) => {
      for (const turn of [-WIDE, 0, WIDE]) {
        paint.save();
        paint.translate(turn, 0);
        draw();
        paint.restore();
      }
    };
    const count = look.brush === "waves" ? 5 : 3;
    for (let at = 0; at < count; at++) {
      const [x, size, lean] = [((at + random() * 0.4) / count) * WIDE, 0.8 + random() * 0.5, random() - 0.5];
      wrap(() => {
        if (look.brush === "reeds")
          for (let leaf = 0; leaf < 7; leaf++) {
            const [from, bend, tall] = [x + (leaf - 3) * 13, (leaf - 3) * 22 + lean * 60, (0.34 + ((leaf * 37) % 7) / 26) * TALL * size];
            const ground = up(foot + 0.05);
            paint.beginPath();
            paint.moveTo(from - 5, ground);
            paint.quadraticCurveTo(from + bend * 0.1, ground - tall * 0.6, from + bend, ground - tall);
            paint.quadraticCurveTo(from + bend * 0.35 + 9, ground - tall * 0.5, from + 6, ground);
            paint.fill();
          }
        if (look.brush === "waves")
          for (let ring = 0; ring < 5; ring++) {
            paint.lineWidth = 9 - ring * 1.3;
            paint.beginPath();
            paint.arc(x, up(0.42 + (at % 2) * 0.24), (28 + ring * 19) * size, Math.PI * 1.02, Math.PI * 1.98);
            paint.stroke();
          }
        if (look.brush === "moons") {
          paint.lineWidth = 15 + random() * 2;
          paint.beginPath();
          paint.ellipse(x, up(0.56 + lean * 0.14), 78 * size, 92 * size, lean, 0.5, 6.1);
          paint.stroke();
        }
      });
    }
  }
  for (let at = 0; at < 420; at++) {
    paint.globalAlpha = 0.25 + random() * 0.5;
    paint.fillStyle = look.speck;
    paint.beginPath();
    paint.arc(random() * WIDE, up(foot + random() ** 1.3 * (1 - foot)), 0.6 + random() ** 4 * 3.4, 0, 7);
    paint.fill();
  }
  paint.globalAlpha = 1;
  // A boca do vaso, onde o esmalte é mais fino.
  paint.fillStyle = `${look.clay}cc`;
  paint.fillRect(0, 0, WIDE, 7);

  const colour = new T.CanvasTexture(skin.canvas);
  colour.colorSpace = T.SRGBColorSpace;
  colour.anisotropy = 8;
  const shine = new T.CanvasTexture(metal.canvas);
  for (const one of [colour, shine]) one.wrapS = T.RepeatWrapping;
  metal.paint.fillStyle = `rgb(0 ${Math.round(look.rough * 255)} 0)`;
  metal.paint.fillRect(0, 0, WIDE, TALL);
  return {
    look,
    colour,
    shine,
    /** O vaso consertado vai cair de novo: as emendas de ouro viram parte dele. */
    scar(seams: readonly Seam[]) {
      for (const [to, ink, wide] of [[paint, "#8a5a14", 9], [paint, "#eebb4d", 6.5], [metal.paint, "rgb(0 70 255)", 8]] as const) {
        to.strokeStyle = ink;
        to.lineWidth = wide;
        to.lineJoin = to.lineCap = "round";
        for (const { line } of seams)
          for (const turn of [-clay.around, 0, clay.around]) {
            to.beginPath();
            for (const [x, y] of line) to.lineTo(((x + turn) / clay.around) * WIDE, up(y / clay.tall));
            to.stroke();
          }
      }
      colour.needsUpdate = shine.needsUpdate = true;
    },
    stop() {
      colour.dispose();
      shine.dispose();
    },
  };
}
export type Skin = ReturnType<typeof createGlaze>;
