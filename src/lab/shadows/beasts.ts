import type { Beast, Spot } from "./hands";

/**
 * Os bichos, sempre virados para a direita, com o chão em y = 0. Tudo é sombra: preto chapado,
 * e furado onde a luz passa. Eles são bonecos de recorte: `Act` diz como cada junta está.
 */
export type Act = {
  /** O ciclo do passo, em radianos, e o relógio do que respira sozinho. */
  step: number;
  time: number;
  /** De 0, de pé, a 1, deitado. */
  low: number;
  /** De -1, olhando para cima, a 1, com a cabeça no chão. */
  head: number;
  /** A boca, de 0 a 1. */
  open: number;
  /** O que cada bicho tem de seu: orelhas, asas, chifres, pescoço, casco, pinças ou antenas. De -1 a 1. */
  a: number;
  b: number;
  /** O olho: 0 fechado, 1 aberto. */
  eye: number;
  /** 1 quando está no ar, sem chão embaixo. */
  air: number;
  /** A cauda, de 0 a 1. */
  wag: number;
};
export const AT_EASE: Act = { step: 0.6, time: 0, low: 0, head: 0, open: 0, a: 0, b: 0, eye: 1, air: 0, wag: 0.25 };

type Paint = CanvasRenderingContext2D;
const mix = (from: number, to: number, part: number) => from + (to - from) * part;
const blob = (paint: Paint, x: number, y: number, rx: number, ry: number, turn = 0) => {
  paint.beginPath();
  paint.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, 7);
  paint.fill();
};
const line = (paint: Paint, width: number, ...points: [number, number][]) => {
  paint.lineWidth = width;
  paint.beginPath();
  points.forEach(([x, y]) => paint.lineTo(x, y));
  paint.stroke();
};
const curve = (paint: Paint, width: number, [ax, ay, bx, by, cx, cy]: number[]) => {
  paint.lineWidth = width;
  paint.beginPath();
  paint.moveTo(ax, ay);
  paint.quadraticCurveTo(bx, by, cx, cy);
  paint.stroke();
};
/** Uma fita que afina de uma ponta à outra, para caudas, trombas e antenas. */
const ribbon = (paint: Paint, from: number, to: number, [ax, ay, bx, by, cx, cy]: number[]) => {
  for (let at = 0; at <= 12; at++) {
    const part = at / 12;
    const back = 1 - part;
    const wide = mix(from, to, part) / 2;
    blob(paint, back * back * ax + 2 * back * part * bx + part * part * cx, back * back * ay + 2 * back * part * by + part * part * cy, wide, wide);
  }
};
const shape = (paint: Paint, draw: () => void) => {
  paint.beginPath();
  draw();
  paint.fill();
};
/** Para ler o contorno, o boneco é desenhado sem nenhum furo. */
let solid = false;
/** Onde o papel foi furado, a luz da vela passa. */
const light = (paint: Paint, draw: () => void) => {
  if (solid) return;
  paint.save();
  paint.globalCompositeOperation = "destination-out";
  draw();
  paint.restore();
};
/** O olho é um furo redondo que fecha em uma linha. */
const eye = (paint: Paint, x: number, y: number, r: number, open: number) =>
  light(paint, () => (open > 0.25 ? blob(paint, x, y, r, r * open) : curve(paint, r * 0.55, [x - r * 1.2, y - r * 0.1, x, y + r * 0.9, x + r * 1.2, y - r * 0.1])));
const at = (paint: Paint, x: number, y: number, turn: number, draw: () => void) => {
  paint.save();
  paint.translate(x, y);
  paint.rotate(turn);
  draw();
  paint.restore();
};

type Gait = { stride: number; lift: number; bend: number; wide: number };
/** Uma perna de dois ossos: o pé dá o passo e o joelho se arranja. Deitado, ela se recolhe embaixo do corpo. */
function leg(paint: Paint, x: number, y: number, step: number, { low, air }: Act, { stride, lift, bend, wide }: Gait) {
  const tall = -y;
  const hip = y * (1 - low * 0.66);
  const foot = { x: x + Math.cos(step) * stride * (1 - low) + low * wide * 1.6, y: -Math.max(0, -Math.sin(step)) * lift * (1 - low) - air * tall * 0.05 };
  const bone = tall * mix(0.54, 0.24, low);
  const [dx, dy] = [foot.x - x, foot.y - hip];
  const away = Math.max(1e-3, Math.min(bone * 1.999, Math.hypot(dx, dy)));
  const out = Math.sqrt(Math.max(0, bone * bone - (away / 2) ** 2)) * bend;
  const knee: [number, number] = [x + dx / 2 + (dy / away) * out, hip + dy / 2 - (dx / away) * out];
  line(paint, wide * 1.35, [x, hip], knee);
  line(paint, wide, knee, [foot.x, foot.y - wide * 0.4]);
  line(paint, wide * 1.05, [foot.x, foot.y - wide * 0.45], [foot.x + wide * 0.6, foot.y - wide * 0.45]);
}
/** O corpo desce junto com as pernas recolhidas. */
const sink = (paint: Paint, tall: number, { low, time }: Act) => paint.translate(0, tall * 0.66 * low + Math.sin(time * 1.7) * low * 1.3);

const DRAW: Record<Beast, (paint: Paint, act: Act) => void> = {
  rabbit(paint, act) {
    const { step, time, low, head, open, a, b, air } = act;
    // O pulo: metade do ciclo no ar, esticado; a outra metade recolhido no chão.
    const hop = Math.max(0, Math.sin(step)) * (1 - low) * (1 - air * 0.6);
    const crouch = Math.max(0, -Math.sin(step)) * (1 - low);
    paint.scale(1 + low * 0.08, 1 - low * 0.2 + Math.sin(time * 1.9) * low * 0.015);
    paint.translate(0, -hop * 40);
    paint.rotate(Math.cos(step) * -0.16 * (hop > 0 ? 1 : 0));
    curve(paint, 13, [-30, -30, -44 - hop * 22, -14 + hop * 4, -26 - hop * 42, -6 + hop * 10]);
    curve(paint, 10, [24, -34, 32 + hop * 18, -20, 30 + hop * 32, -5 + hop * 2]);
    curve(paint, 9, [16, -34, 20 + hop * 14, -18, 18 + hop * 34, -5 + hop * 5]);
    shape(paint, () => {
      // As costas em um arco só, da anca ao ombro.
      const sit = crouch * 4;
      paint.moveTo(-58, -30 + sit);
      paint.bezierCurveTo(-60 - hop * 6, -66 + sit, -26, -76 + sit + hop * 8, 4, -66 + sit);
      paint.bezierCurveTo(22, -62 + sit, 40, -56 + sit, 40, -42 + sit);
      paint.bezierCurveTo(38, -24 + sit, 14, -18 + sit, -14, -12 + sit);
      paint.bezierCurveTo(-42, -4 + sit, -56, -10 + sit, -58, -30 + sit);
    });
    blob(paint, -61, -42 + crouch * 4, 11, 11);
    const down = Math.max(0, head) * 34 + low * 12;
    const nod = crouch * 5 + down + Math.min(0, head) * 7;
    line(paint, 26, [22, -50 + crouch * 4], [32, -68 + nod]);
    blob(paint, 38, -72 + nod, 23, 17, 0.35 + Math.max(0, head) * 0.3);
    // O focinho treme quando ele cheira ou mastiga.
    blob(paint, 56, -66 + nod - open * 1.5, 9, 7.5);
    blob(paint, 49, -60 + nod + open * 5, 9, 5, 0.2);
    const back = -0.28 - hop * 0.55 - low * 0.95 + Math.sin(time * 5) * 0.04 * (1 - low);
    for (const [x, turn, fold] of [[29, back - 0.16 - a * 0.42, Math.max(0, -b)], [37, back + 0.12 + a * 0.42, Math.max(0, b)]]) {
      const long = 34 * (1 - fold * 0.5);
      at(paint, x, -83 + nod, turn, () => {
        shape(paint, () => {
          paint.moveTo(-6, 4);
          paint.bezierCurveTo(-13, -long, -7, -long * 1.9, 1, -long * 2.02);
          paint.bezierCurveTo(9, -long * 1.8, 11, -long * 0.9, 6, 4);
        });
        // A orelha que dobra cai para a frente.
        if (fold > 0.05) at(paint, 1, -long * 1.9, fold * 2.1, () => blob(paint, 0, -long * 0.5, 9, long * 0.66));
      });
    }
    eye(paint, 44, -77 + nod, 3.4, act.eye);
  },
  bird(paint, act) {
    const { step, a, head, open, air, low, time } = act;
    if (air > 0.5) {
      const flap = a;
      paint.translate(0, -flap * 7);
      const wing = (x: number, reach: number) =>
        shape(paint, () => {
          const tip = { x: x - 26 - Math.abs(flap) * 10, y: -flap * reach - 8 };
          paint.moveTo(x + 18, -4);
          paint.quadraticCurveTo(x + 24, tip.y * 0.72, tip.x, tip.y);
          // A borda de trás, em penas.
          let [px, py] = [tip.x, tip.y];
          for (let feather = 1; feather <= 4; feather++) {
            const part = feather / 4;
            const [nx, ny] = [tip.x + (x - 30 - tip.x) * part, tip.y + (4 - tip.y) * part];
            paint.quadraticCurveTo((px + nx) / 2 - 15, (py + ny) / 2 + 5 * Math.sign(flap || 1), nx, ny);
            [px, py] = [nx, ny];
          }
          paint.closePath();
        });
      wing(12, 74);
      shape(paint, () => {
        paint.moveTo(48, -10);
        paint.quadraticCurveTo(26, -27, -8, -17);
        paint.quadraticCurveTo(-46, -8, -92, -16);
        paint.lineTo(-78, -4);
        paint.lineTo(-94, 6);
        paint.quadraticCurveTo(-40, 6, -4, 14);
        paint.quadraticCurveTo(38, 14, 50, -2);
      });
      at(paint, 46, -13, head * 0.3, () => {
        blob(paint, 0, 0, 15, 13);
        for (const side of [-1, 1])
          at(paint, 9, 2, side * open * 0.32, () =>
            shape(paint, () => {
              paint.moveTo(0, side < 0 ? -8 : 5);
              paint.lineTo(27, side < 0 ? 1 : 1.5);
              paint.lineTo(0, 1);
            }),
          );
        eye(paint, 5, -3, 2.8, act.eye);
      });
      wing(0, 96);
      return;
    }
    // Pousado: o corpo roliço, a cauda para baixo e duas pernas de arame.
    const peck = Math.max(0, head);
    const bob = Math.abs(Math.sin(step)) * 4 * (1 - low);
    for (const x of [-3, 9]) {
      line(paint, 3.4, [x, -24 * (1 - low * 0.7)], [x + Math.cos(step + x) * 5 * (1 - low), -2]);
      line(paint, 3, [x - 5, -1.5], [x + 11, -1.5]);
    }
    paint.translate(0, low * 15 - bob + Math.sin(time * 2) * low);
    at(paint, 0, -40, peck * 0.55, () => {
      shape(paint, () => {
        paint.moveTo(34, -18);
        paint.bezierCurveTo(44, 8, 20, 24, -6, 20);
        paint.bezierCurveTo(-26, 18, -44, 22, -84, 34);
        paint.lineTo(-88, 22);
        paint.bezierCurveTo(-54, 2, -30, -22, 6, -24);
      });
      at(paint, 24, -25, peck * 0.5 + head * 0.15, () => {
        blob(paint, 0, 0, 18, 16);
        for (const side of [-1, 1])
          at(paint, 13, 1, side * open * 0.3, () =>
            shape(paint, () => {
              paint.moveTo(0, side < 0 ? -7 : 6);
              paint.lineTo(23, side < 0 ? 1 : 1.5);
              paint.lineTo(0, 1);
            }),
          );
        eye(paint, 5, -3, 3, act.eye);
      });
      // A asa fechada aparece por um corte de luz.
      light(paint, () => curve(paint, 2.2, [10, -4, -6, 14, -46, 16]));
    });
  },
  ox(paint, act) {
    const { step, time, head, open, a, b, low, wag } = act;
    const gait = { stride: 17, lift: 11, wide: 11 };
    leg(paint, -56, -62, step + Math.PI, act, { ...gait, bend: 1 });
    leg(paint, 34, -62, step + 0.4, act, { ...gait, bend: -1 });
    paint.save();
    sink(paint, 62, act);
    const swish = Math.sin(time * 2) * (4 + wag * 16);
    curve(paint, 5, [-80, -98, -104, -84 + swish * 0.5, -96 + swish, -46]);
    blob(paint, -96 + swish, -42, 6, 12, 0.2);
    shape(paint, () => {
      paint.moveTo(-84, -98);
      paint.quadraticCurveTo(-50, -110, -8, -101);
      // O cupim, de boi zebu.
      paint.quadraticCurveTo(8, -140, 34, -130);
      paint.quadraticCurveTo(46, -122, 62, -112);
      paint.quadraticCurveTo(74, -84, 58, -66);
      // A barbela.
      paint.quadraticCurveTo(54, -38, 40, -44);
      paint.quadraticCurveTo(0, -36, -44, -44);
      paint.quadraticCurveTo(-90, -44, -84, -98);
    });
    const bow = Math.max(0, head);
    at(paint, 60 + bow * 10, -106 + bow * 44 - low * 4, Math.sin(step * 2) * 0.05 * (1 - low) + 0.02 + head * 0.32, () => {
      line(paint, 40, [-14, 6 - bow * 20], [16, 6]);
      // Os chifres: largos na base, em meia-lua, até a ponta fina.
      at(paint, 10, -8, -a * 0.28, () =>
        shape(paint, () => {
          paint.moveTo(-2, 2);
          paint.bezierCurveTo(-24, -18, -22, -46, 4, -62);
          paint.bezierCurveTo(-6, -40, -4, -20, 16, -4);
        }),
      );
      at(paint, 32, -6, b * 0.28, () =>
        shape(paint, () => {
          paint.moveTo(-8, -2);
          paint.bezierCurveTo(12, -10, 24, -30, 14, -56);
          paint.bezierCurveTo(42, -32, 34, -6, 6, 8);
        }),
      );
      blob(paint, 24, 4, 24, 19, 0.5);
      shape(paint, () => {
        paint.moveTo(14, 14);
        paint.quadraticCurveTo(28, 38, 46, 46);
        paint.quadraticCurveTo(64, 54, 73, 42);
        paint.quadraticCurveTo(76, 32, 62, 22);
        paint.quadraticCurveTo(50, 10, 42, -8);
      });
      at(paint, 30, 26, open * 0.3, () =>
        shape(paint, () => {
          paint.moveTo(-10, 2);
          paint.quadraticCurveTo(8, 24, 26, 27);
          paint.quadraticCurveTo(38, 26, 32, 14);
          paint.lineTo(4, -6);
        }),
      );
      at(paint, 8, 2, Math.sin(time * 1.3) * 0.12 + a * 0.3, () => blob(paint, -10, 5, 19, 7, 0.75));
      eye(paint, 35, 7, 3.2, act.eye);
      light(paint, () => blob(paint, 65, 38, 2, 3, 0.7));
    });
    paint.restore();
    leg(paint, -66, -62, step, act, { ...gait, bend: 1 });
    leg(paint, 44, -62, step + Math.PI + 0.4, act, { ...gait, bend: -1 });
  },
  dog(paint, act) {
    const { step, time, head, open, a, low, wag } = act;
    const gait = { stride: 24, lift: 18, wide: 9 };
    const bob = Math.sin(step * 2) * 3 * (1 - low);
    leg(paint, -40, -50, step + Math.PI * 0.9, act, { ...gait, bend: 1 });
    leg(paint, 26, -50, step + 0.3, act, { ...gait, bend: -1 });
    paint.save();
    sink(paint, 50, act);
    paint.translate(0, bob);
    const wave = Math.sin(time * (4 + wag * 15)) * (2 + wag * 13) * (1 - low * 0.6);
    ribbon(paint, 11, 5, [-50, -66, -76, mix(-72, -58, low), -80 + wave, mix(-102, -44, low) + Math.abs(wave) * 0.4]);
    shape(paint, () => {
      paint.moveTo(-56, -72);
      paint.quadraticCurveTo(-16, -80, 24, -80);
      paint.quadraticCurveTo(50, -78, 44, -52);
      paint.quadraticCurveTo(26, -30, 6, -42);
      paint.quadraticCurveTo(-18, -52, -36, -40);
      paint.quadraticCurveTo(-64, -42, -56, -72);
    });
    const bow = Math.max(0, head) + low * 0.55;
    const face = { x: 54 + bow * 12, y: -100 + bow * 50 + Math.min(0, head) * 6 };
    line(paint, 27, [32, -66], [face.x - 4, face.y + 8]);
    at(paint, face.x, face.y, -0.08 + Math.sin(step * 2) * 0.05 * (1 - low) + head * 0.3, () => {
      blob(paint, 2, 0, 21, 18);
      // O focinho em cima fica; o de baixo é que abre.
      shape(paint, () => {
        paint.moveTo(8, -12);
        paint.quadraticCurveTo(20, -9, 42, -6);
        paint.quadraticCurveTo(51, -3, 46, 4);
        paint.lineTo(12, 9);
      });
      at(paint, 8, 6, 0.1 + open * 0.5, () =>
        shape(paint, () => {
          paint.moveTo(-6, -2);
          paint.lineTo(30, -2);
          paint.quadraticCurveTo(35, 3, 28, 5);
          paint.quadraticCurveTo(8, 11, -6, 11);
        }),
      );
      blob(paint, 46, -3, 5, 5);
      // A orelha: caída em repouso, em pé quando ele escuta.
      at(paint, -9, -8, 0.35 + Math.max(0, a) * 2.3 + bob * 0.04, () =>
        shape(paint, () => {
          paint.moveTo(-5, -4);
          paint.bezierCurveTo(-13, 12, -10, 32, 0, 36);
          paint.bezierCurveTo(10, 30, 10, 10, 6, -4);
        }),
      );
      eye(paint, 13, -6, 3, act.eye);
    });
    paint.restore();
    leg(paint, -46, -52, step, act, { ...gait, bend: 1 });
    leg(paint, 34, -50, step + Math.PI + 0.3, act, { ...gait, bend: -1 });
  },
  giraffe(paint, act) {
    const { step, time, head, open, a, low } = act;
    const gait = { stride: 24, lift: 15, wide: 9 };
    leg(paint, -38, -112, step + Math.PI, act, { ...gait, bend: 1 });
    leg(paint, 26, -112, step + 0.5, act, { ...gait, bend: -1 });
    paint.save();
    sink(paint, 112, act);
    const swish = Math.sin(time * 2.4) * 6;
    curve(paint, 4, [-52, -134, -70, -120, -64 + swish, -92]);
    blob(paint, -64 + swish, -88, 4, 9);
    shape(paint, () => {
      paint.moveTo(-56, -134);
      paint.quadraticCurveTo(-20, -156, 26, -166);
      paint.quadraticCurveTo(54, -152, 44, -118);
      paint.quadraticCurveTo(24, -96, -14, -98);
      paint.quadraticCurveTo(-56, -94, -56, -134);
    });
    light(paint, () => {
      for (const [x, y, p, q, turn] of [[-38, -130, 8, 7, 0.2], [-18, -138, 7, 6, 0.5], [2, -145, 8, 6, -0.2], [-26, -115, 7, 6, 0.4], [-4, -122, 9, 7, 0], [18, -128, 8, 7, 0.4], [14, -109, 6, 4, 0], [-42, -112, 4, 6, 0]]) blob(paint, x, y, p, q, turn);
    });
    // O pescoço gira no ombro e ainda se curva: é ele que cumprimenta, come e dorme.
    const bow = Math.max(-0.25, Math.max(head, 0) * 1.05 + a * 0.5 + low * 0.55) + Math.sin(step) * 0.05 * (1 - low);
    const spine = [0, 1, 2, 3, 4, 5, 6].map((part) => {
      const turn = -0.34 + part * 0.03 - bow * (1.45 + part * 0.1);
      return -turn;
    });
    let [x, y] = [30, -150];
    const bones = spine.map((turn, part) => {
      const from = { x, y, turn };
      x += Math.sin(turn) * 22;
      y -= Math.cos(turn) * 22;
      return { ...from, wide: mix(38, 17, Math.min(1, part / 5)) };
    });
    bones.forEach((bone, part) => {
      const next = bones[part + 1] ?? { x, y, wide: 16 };
      line(paint, (bone.wide + next.wide) / 2, [bone.x, bone.y], [next.x, next.y]);
    });
    light(paint, () => bones.slice(0, 6).forEach((bone, part) => at(paint, bone.x, bone.y, bone.turn, () => blob(paint, part % 2 ? 3.5 : -3.5, -11, mix(7, 3, part / 6), mix(8, 5, part / 6), 0.3))));
    const last = bones[6].turn;
    at(paint, x, y, mix(0, last * 0.62 - 0.2, Math.min(1, Math.max(0, last - 0.2))), () => {
      blob(paint, 2, -4, 15, 12, 0.2);
      shape(paint, () => {
        paint.moveTo(4, -14);
        paint.quadraticCurveTo(24, -8, 38, 1);
        paint.quadraticCurveTo(42, 9, 34, 10);
        paint.lineTo(6, 6);
      });
      at(paint, 10, 5, open * 0.4, () => line(paint, 7, [0, 1], [24, 5]));
      line(paint, 4.5, [-4, -12], [-8, -30]);
      line(paint, 4.5, [4, -14], [3, -32]);
      blob(paint, -8, -31, 4, 4);
      blob(paint, 3, -33, 4, 4);
      at(paint, -8, -8, a * 0.5 + Math.sin(time * 1.1) * 0.08, () => blob(paint, -8, 0, 12, 5, -0.35));
      eye(paint, 8, -7, 3, act.eye);
    });
    paint.restore();
    leg(paint, -46, -112, step, act, { ...gait, bend: 1 });
    leg(paint, 34, -112, step + Math.PI + 0.5, act, { ...gait, bend: -1 });
  },
  turtle(paint, act) {
    const { step, time, head, open, a, low } = act;
    // `a` é o quanto ela está para fora do casco.
    const out = Math.max(0, Math.min(1, (a + 1) / 2)) * (1 - low * 0.75);
    const gait = { stride: 9 * out, lift: 6 * out, wide: 12 };
    const still = { ...act, low: 0 };
    const hide = (1 - out) * 14;
    paint.translate(0, hide * 0.6);
    if (out > 0.12) {
      leg(paint, -32, -20, step + Math.PI, still, { ...gait, bend: 0.4 });
      leg(paint, 28, -20, step, still, { ...gait, bend: -0.4 });
      ribbon(paint, 8, 3, [-50, -20, -60, -16, -66 + hide, -12]);
    }
    const peek = Math.sin(time * 1.3) * 3 * out;
    const nose = { x: mix(40, 74, out) + peek, y: mix(-26, -46, out) + Math.max(0, head) * 32 + Math.min(0, head) * 8 };
    if (out > 0.05) {
      ribbon(paint, 18, 13, [36, -24, mix(44, 58, out), -22, nose.x - 8, nose.y + 2]);
      at(paint, nose.x, nose.y, head * 0.3, () => {
        blob(paint, 0, -1, 14, 9.5, 0.1);
        at(paint, -4, 3, open * 0.45, () => blob(paint, 5, 2, 12, 5.5, 0.05));
        eye(paint, 5, -4, 2.6, act.eye);
      });
    }
    shape(paint, () => {
      paint.moveTo(-60, -18);
      paint.bezierCurveTo(-52, -84, 44, -84, 54, -18);
      paint.quadraticCurveTo(0, -8, -60, -18);
    });
    if (out > 0.12) {
      leg(paint, -40, -20, step, still, { ...gait, bend: 0.4 });
      leg(paint, 36, -20, step + Math.PI, still, { ...gait, bend: -0.4 });
    }
    light(paint, () => {
      line(paint, 2.6, [-51, -30], [-26, -34], [0, -31], [24, -34], [47, -30]);
      line(paint, 2.6, [-26, -34], [-15, -52], [11, -52], [24, -34]);
      line(paint, 2.6, [-15, -52], [-20, -62]);
      line(paint, 2.6, [11, -52], [17, -61]);
      line(paint, 2.6, [0, -31], [0, -20]);
    });
  },
  owl(paint, act) {
    const { a, head, open, air, low, time, step } = act;
    const fly = air > 0.5;
    const tall = fly ? 0 : -66 + low * 8;
    if (fly) {
      paint.translate(0, -a * 9);
      for (const side of [-1, 1]) {
        paint.save();
        paint.scale(side, 1);
        // Asa larga, de ponta arredondada, com as penas abertas como dedos.
        const lift = -a * 88;
        shape(paint, () => {
          paint.moveTo(8, -22);
          paint.bezierCurveTo(50, -30 + lift * 0.35, 92, -34 + lift * 0.8, 150 - Math.abs(a) * 16, -8 + lift);
          const feathers = 6;
          for (let feather = 1; feather <= feathers; feather++) {
            const from = (feather - 1) / feathers;
            const to = feather / feathers;
            const spot = (part: number): [number, number] => [mix(150 - Math.abs(a) * 16, 14, part), mix(-8 + lift, 34, part ** 0.8)];
            const [px, py] = spot(from);
            const [nx, ny] = spot(to);
            paint.quadraticCurveTo((px + nx) / 2 + 8, (py + ny) / 2 + 27 - feather * 1.5, nx, ny);
          }
          paint.lineTo(8, 30);
        });
        paint.restore();
      }
      shape(paint, () => {
        paint.moveTo(-15, 30);
        paint.quadraticCurveTo(-18, 52, -12, 62);
        paint.quadraticCurveTo(0, 56, 12, 62);
        paint.quadraticCurveTo(18, 52, 15, 30);
      });
    } else {
      // Os pés seguram o galho, a telha ou o chão.
      for (const x of [-13, 13]) for (const toe of [-6, 0, 6]) line(paint, 4.5, [x, -7], [x + toe, -2.5]);
      paint.translate(0, Math.sin(time * 1.6) * low * 1.5 - Math.abs(Math.sin(step)) * 3 * (1 - low));
      shape(paint, () => {
        paint.moveTo(-10, -4);
        paint.lineTo(0, 9);
        paint.lineTo(10, -4);
      });
    }
    at(paint, 0, tall, 0, () => {
      shape(paint, () => {
        paint.moveTo(-32, -16);
        paint.bezierCurveTo(-42, 22, -36, 58, 0, 62);
        paint.bezierCurveTo(36, 58, 42, 22, 32, -16);
      });
      if (!fly) {
        // As asas fechadas abraçam o corpo e se afastam quando ela se ajeita.
        for (const side of [-1, 1]) at(paint, side * 30, -8, side * (-0.1 - Math.max(0, a) * 0.5), () => blob(paint, side * 4, 30, 11, 36, side * -0.12));
        light(paint, () => {
          for (const [x, y] of [[-10, 20], [0, 24], [10, 20], [-5, 34], [5, 34]]) curve(paint, 2.2, [x - 4, y, x, y + 5, x + 4, y]);
        });
      }
      at(paint, 0, -18, head * 0.55, () => {
        shape(paint, () => {
          paint.moveTo(-35, 4);
          paint.bezierCurveTo(-38, -18, -36, -32, -32, -46);
          paint.quadraticCurveTo(-20, -38, 0, -36);
          paint.quadraticCurveTo(20, -38, 32, -46);
          paint.bezierCurveTo(36, -32, 38, -18, 35, 4);
          paint.bezierCurveTo(30, 22, -30, 22, -35, 4);
        });
        for (const side of [-1, 1]) {
          const look = head * 2.5;
          if (act.eye > 0.25) {
            light(paint, () => blob(paint, side * 15, -9, 12, 12 * act.eye));
            blob(paint, side * 15 + look, -9, 5.4, 5.4 * Math.min(1, act.eye * 1.2));
          } else light(paint, () => curve(paint, 2.6, [side * 15 - 9, -9, side * 15, 1, side * 15 + 9, -9]));
        }
        light(paint, () => {
          paint.beginPath();
          paint.moveTo(-4.5, -3);
          paint.lineTo(4.5, -3);
          paint.lineTo(0, 7 + open * 5);
          paint.fill();
        });
      });
    });
  },
  crab(paint, act) {
    const { step, time, a, b, open, low, head } = act;
    const sit = low * 14;
    for (const side of [-1, 1])
      for (let pair = 0; pair < 3; pair++) {
        const swing = Math.sin(step + pair * 2.1 + (side > 0 ? Math.PI : 0));
        const knee: [number, number] = [side * (52 + pair * 7), -46 + pair * 9 + sit - Math.max(0, swing) * 6];
        line(paint, 8.5 - pair, [side * (26 + pair * 4), -32 + sit], knee);
        line(paint, 6 - pair * 0.8, knee, [side * (64 + pair * 9 - Math.abs(pair - 1) * 2) + swing * 7, -3 - Math.max(0, swing) * 7]);
      }
    paint.translate(0, sit + Math.sin(step * 2) * 1.5);
    for (const [side, gap] of [[-1, a], [1, b]] as const) {
      const wave = Math.sin(time * 1.4 + side) * 3;
      const elbow: [number, number] = [side * 62, -62 + low * 20];
      const wrist: [number, number] = [side * (64 - low * 20), -92 + wave + low * 48];
      line(paint, 12, [side * 34, -46], elbow);
      line(paint, 11, elbow, wrist);
      paint.save();
      paint.translate(...wrist);
      paint.scale(side, 1);
      paint.rotate(-0.25 + low * 1.2);
      // A pinça: um dedo grosso parado e outro fino que abre.
      const wide = 0.1 + Math.max(0, gap) * 0.75;
      at(paint, 0, 0, wide * 0.6, () =>
        shape(paint, () => {
          paint.moveTo(-10, 4);
          paint.bezierCurveTo(-4, 12, 18, 8, 20, -14);
          paint.bezierCurveTo(21, -30, 12, -42, 3, -47);
          paint.bezierCurveTo(8, -32, 6, -18, -2, -12);
        }),
      );
      at(paint, -4, -6, -wide, () =>
        shape(paint, () => {
          paint.moveTo(7, 4);
          paint.bezierCurveTo(-12, 4, -18, -16, -12, -30);
          paint.bezierCurveTo(-10, -37, -5, -42, 0, -44);
          paint.bezierCurveTo(-5, -28, -2, -14, 8, -6);
        }),
      );
      paint.restore();
    }
    shape(paint, () => {
      paint.moveTo(-46, -44);
      paint.bezierCurveTo(-40, -68, 40, -68, 46, -44);
      paint.bezierCurveTo(44, -22, 24, -14, 0, -14);
      paint.bezierCurveTo(-24, -14, -44, -22, -46, -44);
    });
    for (const side of [-1, 1]) {
      line(paint, 5, [side * 13, -58], [side * 15 + head * 3, -76]);
      blob(paint, side * 15 + head * 3, -79, 8.5, 8.5);
      eye(paint, side * 15 + head * 5, -80, 3.3, act.eye);
    }
    light(paint, () => {
      const smile = 5 + open * 7;
      curve(paint, 2.6, [-13, -33, 0, -33 + smile, 13, -33]);
      for (const [x, y] of [[-26, -48], [26, -48], [0, -53]]) blob(paint, x, y, 2.4, 2.4);
    });
  },
  snail(paint, act) {
    const { step, time, a, b, open, low, head } = act;
    const ripple = Math.sin(step) * 5 * (1 - low);
    const out = 1 - low * 0.8;
    shape(paint, () => {
      paint.moveTo(-78 - ripple, -1);
      paint.quadraticCurveTo(-46, -18, -20, -18);
      paint.lineTo(34, -20);
      paint.bezierCurveTo(mix(30, 52, out), -26, mix(34, 54, out), mix(-26, -52, out) + Math.max(0, head) * 22, mix(40, 66, out), mix(-28, -60, out) + Math.max(0, head) * 30);
      paint.bezierCurveTo(mix(54, 88, out), mix(-28, -58, out) + Math.max(0, head) * 30, mix(56, 86, out) + ripple, mix(-16, -28, out) + Math.max(0, head) * 12, mix(50, 72, out) + ripple, -1);
    });
    const face = { x: mix(46, 73, out), y: mix(-22, -50, out) + Math.max(0, head) * 32 };
    blob(paint, face.x, face.y, 14 * mix(0.7, 1, out), 12 * mix(0.7, 1, out));
    for (const [x, limb, lean] of [[-4, a, -0.12], [6, b, 0.42]]) {
      const long = (16 + 17 * ((limb + 1) / 2)) * out;
      const turn = lean + limb * 0.22 + Math.sin(time * 1.6 + x) * 0.07;
      const tip: [number, number] = [face.x + x + Math.sin(turn) * long, face.y - 6 - Math.cos(turn) * long];
      if (long > 5) {
        line(paint, 4.4, [face.x + x, face.y - 5], tip);
        blob(paint, ...tip, 5, 5);
      }
    }
    light(paint, () => {
      curve(paint, 2.2, [face.x + 3, face.y + 5, face.x + 7, face.y + 7 + open * 4, face.x + 11, face.y + 3]);
    });
    eye(paint, face.x + 4, face.y - 2, 2.6, act.eye);
    // O casco: a espiral é um corte só, por onde a luz entra.
    at(paint, -12, -54 + Math.sin(time * 1.7) * low, Math.sin(step) * 0.03, () => {
      blob(paint, 0, 0, 46, 43);
      blob(paint, 18, 26, 30, 16, 0.3);
      light(paint, () => {
        paint.lineWidth = 3.2;
        paint.beginPath();
        for (let turn = 0; turn < 15.2; turn += 0.2) {
          const far = 3 + turn * 2.15;
          paint.lineTo(Math.cos(turn + 0.6) * far - 2, Math.sin(turn + 0.6) * far * 0.94);
        }
        paint.stroke();
      });
    });
  },
  whale(paint, act) {
    const { a, open, time, head } = act;
    paint.translate(0, -70);
    const tail = a * 34;
    paint.rotate(head * 0.16);
    shape(paint, () => {
      paint.moveTo(150, -6);
      paint.bezierCurveTo(146, -56, 70, -74, 0, -62);
      paint.bezierCurveTo(-60, -52, -104, -24, -150, -14 + tail);
      // A cauda: dois lobos com um entalhe no meio.
      paint.bezierCurveTo(-166, -38 + tail * 1.5, -190, -58 + tail * 1.7, -214, -58 + tail * 1.7);
      paint.bezierCurveTo(-204, -36 + tail * 1.6, -192, -20 + tail * 1.5, -184, -8 + tail * 1.5);
      paint.bezierCurveTo(-196, 4 + tail * 1.5, -208, 18 + tail * 1.6, -212, 38 + tail * 1.7);
      paint.bezierCurveTo(-186, 32 + tail * 1.6, -164, 16 + tail * 1.3, -148, 4 + tail);
      paint.bezierCurveTo(-96, 24, -50, 46, 20, 48);
      paint.lineTo(70, 30);
    });
    at(paint, 60, 12, open * 0.2, () =>
      shape(paint, () => {
        paint.moveTo(-70, 22);
        paint.bezierCurveTo(-20, 48, 60, 40, 92, -8);
        paint.lineTo(0, -14);
      }),
    );
    // A nadadeira rema devagar.
    at(paint, 34, 34, Math.sin(time * 0.9) * 0.3 + 0.35, () =>
      shape(paint, () => {
        paint.moveTo(-16, -8);
        paint.bezierCurveTo(-30, 30, -62, 58, -88, 64);
        paint.bezierCurveTo(-60, 74, -6, 44, 18, 0);
      }),
    );
    light(paint, () => {
      curve(paint, 3, [150, -2, 110, 14, 74, 4 + open * 4]);
      for (const row of [0, 1, 2, 3]) curve(paint, 2.1, [128 - row * 12, 14 + row * 6, 74 - row * 10, 36 + row * 4, 6 - row * 14, 30 + row * 5]);
    });
    eye(paint, 84, -8, 4, act.eye);
  },
};

/**
 * O corpo de cada um em números: unidades por segundo, ciclos de passo a cada cem unidades, altura,
 * meia largura, onde alguém pousa, e onde fica a boca.
 */
export const BODY: Record<Beast, { speed: number; steps: number; tall: number; wide: number; seat: readonly [number, number]; mouth: readonly [number, number] }> = {
  rabbit: { speed: 150, steps: 0.95, tall: 130, wide: 56, seat: [-20, -68], mouth: [60, -60] },
  bird: { speed: 190, steps: 1.05, tall: 80, wide: 52, seat: [0, -64], mouth: [66, -64] },
  ox: { speed: 62, steps: 1.55, tall: 170, wide: 104, seat: [-34, -106], mouth: [128, -64] },
  dog: { speed: 176, steps: 1.0, tall: 125, wide: 74, seat: [-10, -78], mouth: [100, -98] },
  giraffe: { speed: 80, steps: 1.0, tall: 320, wide: 76, seat: [-22, -148], mouth: [118, -286] },
  turtle: { speed: 30, steps: 2.8, tall: 75, wide: 66, seat: [-4, -66], mouth: [86, -44] },
  owl: { speed: 130, steps: 0.8, tall: 130, wide: 46, seat: [0, -130], mouth: [0, -84] },
  crab: { speed: 70, steps: 2.4, tall: 120, wide: 78, seat: [0, -60], mouth: [0, -30] },
  snail: { speed: 13, steps: 3.4, tall: 100, wide: 72, seat: [-12, -98], mouth: [84, -44] },
  whale: { speed: 54, steps: 0.5, tall: 170, wide: 180, seat: [0, -132], mouth: [150, -66] },
};
export const FLIES: readonly Beast[] = ["bird", "owl", "whale"];

/**
 * Onde vai parar cada dedo esticado quando a mão vira bicho, na ordem da mão de quem a olha, da
 * esquerda para a direita, e o lugar por onde o braço é recolhido.
 */
export const ROOTS: Record<Beast, { tips: readonly (readonly [number, number])[]; root: readonly [number, number] }> = {
  rabbit: { tips: [[8, -146], [50, -148]], root: [-10, -12] },
  bird: { tips: [[-34, -96], [-60, -60], [-90, -10], [80, -10]], root: [-10, 12] },
  ox: { tips: [[62, -172], [122, -166]], root: [-20, -40] },
  dog: { tips: [[100, -106]], root: [-52, -56] },
  giraffe: { tips: [[92, -318]], root: [-10, -98] },
  turtle: { tips: [], root: [-60, -18] },
  owl: { tips: [[-148, -90], [-120, -30], [120, -30], [148, -90]], root: [0, 62] },
  crab: { tips: [[-62, -138], [62, -138]], root: [0, -14] },
  snail: { tips: [[66, -84], [92, -80]], root: [0, -4] },
  whale: { tips: [[-212, -128], [150, -76]], root: [0, -24] },
};

/** Dormindo a sério, quem tem perna comprida se enrola: deitado como anda, ele pareceria outro bicho. */
const CURLED: Partial<Record<Beast, (paint: Paint, act: Act) => void>> = {
  dog(paint, { time }) {
    const breath = Math.sin(time * 1.7) * 1.6;
    shape(paint, () => {
      paint.moveTo(-62, -2);
      paint.bezierCurveTo(-74, -30, -48, -60 - breath, -8, -58 - breath);
      paint.bezierCurveTo(34, -56 - breath, 62, -36, 60, -14);
      paint.quadraticCurveTo(60, 0, 40, 0);
      paint.lineTo(-52, 0);
    });
    // A cabeça descansa nas patas, com a orelha caída.
    line(paint, 12, [20, -6], [84, -6]);
    at(paint, 56, -25, 0.24, () => {
      blob(paint, 0, 0, 21, 17);
      shape(paint, () => {
        paint.moveTo(6, -12);
        paint.quadraticCurveTo(22, -8, 40, -4);
        paint.quadraticCurveTo(48, 0, 43, 7);
        paint.lineTo(4, 14);
      });
      blob(paint, 42, 0, 5, 5);
    });
    ribbon(paint, 11, 5, [-54, -10, -84, -4, -92, -22]);
    light(paint, () => {
      curve(paint, 2.6, [34, -38, 26, -16, 42, -8]);
      curve(paint, 2.6, [-22, -6, -46, -40, -14, -36]);
      curve(paint, 2.2, [64, -25, 68, -20, 73, -24]);
    });
    at(paint, 46, -36, 0.5, () =>
      shape(paint, () => {
        paint.moveTo(-6, -4);
        paint.bezierCurveTo(-14, 10, -10, 28, 1, 30);
        paint.bezierCurveTo(10, 24, 10, 8, 6, -4);
      }),
    );
  },
  giraffe(paint, { time }) {
    const breath = Math.sin(time * 1.5) * 1.6;
    line(paint, 10, [-34, -12], [-70, -6], [-36, -5]);
    line(paint, 10, [30, -16], [64, -7], [26, -5]);
    shape(paint, () => {
      paint.moveTo(-60, -4);
      paint.bezierCurveTo(-78, -40, -50, -62 - breath, -10, -62 - breath);
      paint.bezierCurveTo(34, -64 - breath, 62, -46, 52, -6);
      paint.quadraticCurveTo(0, 2, -60, -4);
    });
    // O pescoço faz a volta e a cabeça deita na anca.
    const spine: [number, number][] = [[34, -46], [48, -78], [44, -110], [22, -130], [-8, -130], [-32, -112], [-44, -88]];
    spine.slice(1).forEach((to, part) => line(paint, mix(32, 15, part / 5), spine[part], to));
    at(paint, -46, -80, 0.35, () => {
      blob(paint, 0, 0, 12, 14);
      shape(paint, () => {
        paint.moveTo(-10, 2);
        paint.quadraticCurveTo(-14, 22, -8, 36);
        paint.quadraticCurveTo(0, 42, 6, 34);
        paint.lineTo(11, 2);
      });
      line(paint, 4.5, [-6, -10], [-20, -20]);
      line(paint, 4.5, [0, -12], [-10, -26]);
      blob(paint, -21, -21, 4, 4);
      blob(paint, -11, -27, 4, 4);
      blob(paint, 15, -8, 11, 5, -0.5);
      light(paint, () => curve(paint, 2, [-5, 8, -1, 11, 3, 8]));
    });
    light(paint, () => {
      for (const [x, y, p, q, turn] of [[-6, -46, 8, 7, 0.2], [14, -36, 9, 7, 0.5], [-10, -24, 8, 6, 0], [-32, -18, 6, 6, 0.3], [32, -24, 7, 6, 0.3], [10, -16, 7, 5, 0], [44, -66, 5, 7, 0.3], [48, -92, 4, 6, 0], [36, -116, 5, 5, 0.5], [8, -131, 5, 4, 0], [-18, -124, 4, 4, 0]]) blob(paint, x, y, p, q, turn);
    });
  },
};

/** Desenha o bicho. `act` pode vir incompleto: o resto fica em repouso. */
export function drawBeast(paint: Paint, beast: Beast, x: number, y: number, scale: number, face: 1 | -1, act: Partial<Act>, lean = 0, whole = false, ink = "#000") {
  solid = whole;
  paint.save();
  paint.fillStyle = paint.strokeStyle = ink;
  paint.lineCap = paint.lineJoin = "round";
  paint.translate(x, y);
  paint.scale(scale * face, scale);
  if (lean) paint.rotate(lean);
  const now = { ...AT_EASE, ...act };
  const curl = CURLED[beast];
  const part = curl && !whole ? Math.max(0, (now.low - 0.72) / 0.28) : 0;
  // Uma forma se achata, a outra se ergue no lugar dela.
  paint.scale(1, part < 0.5 ? 1 - part * 0.5 : 0.5 + part * 0.5);
  if (curl && part >= 0.5) curl(paint, now);
  else DRAW[beast](paint, now);
  paint.restore();
}
/** Um ponto do corpo, do desenho para a parede. */
export const spotOn = ([px, py]: readonly [number, number], x: number, y: number, scale: number, face: 1 | -1): Spot => ({ x: x + px * scale * face, y: y + py * scale });
