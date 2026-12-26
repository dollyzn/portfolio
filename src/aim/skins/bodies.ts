import type { Brush } from "./brush";
import { seeded } from "./paint";
import type { Paint } from "./sheet";

/**
 * As pinturas do corpo. O desenho é um retângulo comprido, da traseira (esquerda)
 * à boca do cano (direita). `u` é 1% da altura: o tamanho do traço é o mesmo em
 * toda arma, e as compridas só mostram mais desenho. `focus` é onde o motivo
 * principal aparece inteiro.
 */

/** Um número a cada `step` ao longo da arma. */
const along = (b: Brush, step: number, act: (x: number, index: number) => void, from = 0) => {
  for (let x = from * b.u, i = 0; x < b.w + step * b.u; x += step * b.u, i++) act(x, i);
};
const TAU = Math.PI * 2;

/** Casca de bicho com tubos por baixo, e um furo de ácido que ainda está comendo o metal. */
export const organismo: Paint = (b) => {
  const { u, w, h, focus } = b;
  const random = seeded(426);
  b.base({ color: b.down([0, "#2a343a"], [0.4, "#12181c"], [1, "#040607"]), rough: 0.24, metal: 0.6, height: 0.35 });
  // As costelas, em arco, uma por cima da outra.
  along(b, 15, (x, i) => {
    const arc = (p: Path2D) => { p.moveTo(x, h * 0.2); p.bezierCurveTo(x + 17 * u, h * 0.32, x + 17 * u, h * 0.68, x - 3 * u, h * 0.84); };
    b.stroke(arc, 8.5 * u, { color: "#04070a", height: 0.16, rough: 0.5, metal: 0.4 });
    b.stroke(arc, 5.6 * u, { color: i % 4 ? "#1d262b" : "#2c383e", height: 0.62, rough: 0.2, metal: 0.65 });
    b.at(-1.3 * u, 0, 0, () => b.faint(0.6, () => b.stroke(arc, 0.9 * u, { color: "#8ba3ad", height: 0.7, rough: 0.12, metal: 0.8 })));
  }, -10);
  // Dois tubos correm a arma toda, com anéis.
  for (const [y, thick] of [[0.13, 11], [0.9, 9]]) {
    const line = (p: Path2D) => { p.moveTo(-9 * u, h * y); for (let x = 0; x < w + 60 * u; x += 60 * u) p.bezierCurveTo(x + 20 * u, h * y - 3 * u, x + 40 * u, h * y + 3 * u, x + 60 * u, h * y); };
    b.stroke(line, (thick + 4) * u, { color: "#020304", height: 0.1, rough: 0.7 });
    b.stroke(line, thick * u, { color: "#1a2227", height: 0.66, rough: 0.22, metal: 0.6 });
    along(b, 5, (x) => b.rect(x, h * y - thick * 0.62 * u, 1.7 * u, thick * 1.24 * u, { color: "#070b0d", height: 0.4, rough: 0.45 }));
    b.at(0, -thick * 0.24 * u, 0, () => b.faint(0.55, () => b.stroke(line, 1.1 * u, { color: "#a9bfc8", height: 0.8, rough: 0.1, metal: 0.8 })));
  }
  along(b, 30, (x) => b.dome(x + 6 * u, h * 0.5, 8 * u, 0.24));
  /** Um buraco comido pelo ácido, com o que escorre dele. */
  const burn = (x: number, y: number, size: number) => {
    const s = size * u;
    b.haze(x, y, s * 2.6, "170,255,60", 0.5, true);
    const blob = new Path2D();
    const bumps = Array.from({ length: 11 }, () => 0.72 + random() * 0.5);
    for (let i = 0; i <= 44; i++) {
      const turn = (i / 44) * TAU;
      const at = (i / 4) % 11;
      const [a, c] = [bumps[Math.floor(at)], bumps[(Math.floor(at) + 1) % 11]];
      const far = s * (a + (c - a) * (0.5 - Math.cos((at % 1) * Math.PI) / 2));
      blob.lineTo(x + Math.cos(turn) * far, y + Math.sin(turn) * far * 0.8);
    }
    blob.closePath();
    for (let i = 0; i < size / 3.2; i++) {
      const from = x + (random() - 0.5) * s * 1.5;
      const long = s * (0.9 + random() * 1.5);
      b.stroke((p) => { p.moveTo(from, y + s * 0.2); p.lineTo(from + (random() - 0.5) * 2 * u, y + long); }, (1.2 + random() * 2) * u, { color: "#b8ff3c", glow: "#86e01c", height: 0.75, rough: 0.05 });
      b.fill((p) => p.arc(from, y + long, (1.6 + random() * 1.6) * u, 0, TAU), { color: "#dcff8a", glow: "#a4f52c", height: 0.85, rough: 0.05 });
    }
    b.stroke(blob, 5 * u, { color: "#9be82a", glow: "#7ddb16", height: 0.7, rough: 0.06 });
    b.fill(blob, { color: "#030402", height: 0.05, rough: 0.9 });
    b.stroke(blob, 1.4 * u, { color: "#efffc0", glow: "#d9ff84", height: 0.8, rough: 0.05 });
    b.fill((p) => p.arc(x + s * 0.25, y + s * 0.15, s * 0.16, 0, TAU), { color: "#7ddb16", glow: "#5fae10" });
  };
  burn(focus, h * 0.42, 19);
  along(b, 96, (x) => { if (Math.abs(x - focus) > 50 * u) burn(x + random() * 24 * u, h * (0.3 + random() * 0.3), 5 + random() * 6); }, 30);
};

/** Aço escovado com sulcos de usinagem e gravação a laser. */
export const grafite: Paint = (b) => {
  const { u, w, h, focus } = b;
  const random = seeded(3);
  const mark = focus - 34 * u;
  b.base({ color: b.down([0, "#5b626d"], [0.45, "#3d434c"], [1, "#23272d"]), rough: 0.42, metal: 0.9 });
  for (let i = 0; i < 420; i++) {
    const tone = random() < 0.5 ? "0,0,0" : "255,255,255";
    b.faint(0.05 + random() * 0.09, () => b.rect(random() * w, random() * h, (40 + random() * 160) * u, u * 0.5, { color: `rgb(${tone})`, rough: random() * 0.6 + 0.15, metal: 0.9, height: 0.5 }));
  }
  // O chanfro que corre a arma toda, e sulcos em diagonal.
  b.fill((p) => { p.moveTo(0, h * 0.7); p.lineTo(focus + 80 * u, h * 0.7); p.lineTo(focus + 96 * u, h * 0.86); p.lineTo(w, h * 0.86); p.lineTo(w, h); p.lineTo(0, h); }, { color: "#1b1e23", height: 0.32, rough: 0.55, metal: 0.8 });
  b.seam((p) => { p.moveTo(0, h * 0.7); p.lineTo(focus + 80 * u, h * 0.7); p.lineTo(focus + 96 * u, h * 0.86); p.lineTo(w, h * 0.86); });
  for (let i = 0; i < 5; i++)
    b.stroke((p) => { p.moveTo(w * 0.7 + i * 13 * u, h * 0.2); p.lineTo(w * 0.7 + i * 13 * u - 20 * u, h * 0.62); }, 4.5 * u, { color: "#15181c", height: 0.12, rough: 0.6, metal: 0.6 });
  b.text("NS-19", mark, h * 0.36, 21 * u, { color: "#c9d2de", height: 0.42, rough: 0.7, metal: 0.4 });
  b.text("CAL. PIXEL", mark, h * 0.56, 8.5 * u, { color: "#8d97a5", height: 0.44, rough: 0.7, metal: 0.4 });
  b.rect(mark - 6 * u, h * 0.24, 1.6 * u, 38 * u, { color: "#6aa5ff", height: 0.45, rough: 0.4 });
  b.wear(0.5, 11);
};

/** Raios se abrindo em azul anodizado. */
export const eletrico: Paint = (b) => {
  const { u, w, h } = b;
  const random = seeded(88);
  b.base({ color: b.down([0, "#0b2f96"], [0.5, "#061a5c"], [1, "#020a26"]), rough: 0.24, metal: 0.85 });
  for (let i = 0; i < 26; i++) b.haze(random() * w, random() * h, (30 + random() * 60) * u, random() < 0.5 ? "30,110,255" : "2,6,30", 0.35);
  const bolt = (x: number, y: number, angle: number, long: number, width: number) => {
    const points: [number, number][] = [[x, y]];
    let turn = angle;
    for (let i = 0; i < long; i++) {
      turn = angle + (random() - 0.5) * 1.9;
      const step = (6 + random() * 9) * u;
      x += Math.cos(turn) * step;
      y += Math.sin(turn) * step * 0.75;
      points.push([x, y]);
      if (width > 1 && random() < 0.34) bolt(x, y, angle + (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.7), Math.ceil(long * 0.45), width * 0.5);
    }
    const line = new Path2D();
    points.forEach(([px, py], i) => (i ? line.lineTo(px, py) : line.moveTo(px, py)));
    b.faint(0.16, () => b.stroke(line, width * 6 * u, { color: "#1f7dff", glow: "#0a48c8" }));
    b.faint(0.4, () => b.stroke(line, width * 2.6 * u, { color: "#4db4ff", glow: "#1c74ff" }));
    b.stroke(line, width * u, { color: "#eafaff", glow: "#a9e2ff", height: 0.7, rough: 0.2, metal: 0.2 });
  };
  along(b, 190, (x) => {
    bolt(x, h * (0.15 + random() * 0.3), 0.12, 17, 2.4);
    bolt(x + 90 * u, h * (0.6 + random() * 0.25), -0.14, 13, 1.7);
  }, -20);
  b.wear(0.12, 7, "150,190,255");
};

/** Branco cerâmico em placas, com azul, preto e marcação de fábrica. */
export const precisao: Paint = (b) => {
  const { u, h, focus, turned } = b;
  /** A tantos `u` do ponto de destaque, sempre no sentido da boca do cano. */
  const to = (at: number) => focus + (turned ? -at : at) * u;
  const align = turned ? "right" : "left";
  b.base({ color: b.down([0, "#e6e9ee"], [1, "#aeb5bf"]), rough: 0.28, height: 0.6 });
  const plate = (points: [number, number][], color: string, height = 0.6) => {
    const shape = new Path2D();
    points.forEach(([x, y], i) => (i ? shape.lineTo(to(x), y * h) : shape.moveTo(to(x), y * h)));
    shape.closePath();
    b.fill(shape, { color, height, rough: 0.3 });
    b.seam(shape, 1.5 * u);
  };
  plate([[-2000, 0], [-86, 0], [-40, 1], [-2000, 1]], "#14171c", 0.45);
  plate([[-78, 0], [-60, 0], [-14, 1], [-32, 1]], "#0b3bb8");
  plate([[52, 0.64], [266, 0.64], [286, 1], [32, 1]], "#1b1f26", 0.42);
  plate([[366, 0], [392, 0], [352, 1], [326, 1]], "#0b3bb8");
  b.text("PRECISÃO", to(74), h * 0.83, 18 * u, { color: "#f2f5f9", height: 0.5 }, align);
  b.text("20/20", to(-30), h * 0.3, 30 * u, { color: "#0b3bb8", height: 0.66 }, align);
  b.text("SEM ERRAR", to(-12), h * 0.53, 10 * u, { color: "#2b313a" }, align);
  // O alvo, na frente.
  for (const [radius, color] of [[25, "#14171c"], [21, "#f4f6f8"], [15, "#14171c"], [11, "#f4f6f8"], [5, "#ff5a1f"]] as const)
    b.fill((p) => p.arc(to(300), h * 0.34, radius * u, 0, TAU), { color, height: 0.62 });
  for (let i = 0; i < 7; i++) b.rect(to(88 + i * 5), h * 0.12, 2.4 * u, 6 * u, { color: i < 5 ? "#ff5a1f" : "#9aa2ad" });
  for (const at of [-40, 336, 470]) b.bolt(to(at), h * 0.16, 3 * u, { color: "#8b929c" });
  b.wear(0.14, 21, "90,96,106");
};

/** A grande onda, em camadas de espuma. */
export const mar: Paint = (b) => {
  const { u, w, h, focus } = b;
  const random = seeded(1831);
  b.base({ color: b.down([0, "#0b4a6e"], [0.4, "#e9d9b0"], [0.55, "#d9b98a"], [1, "#0a3a5c"]), rough: 0.35, height: 0.35 });
  b.fill((p) => p.arc(focus, h * 0.27, 21 * u, 0, TAU), { color: "#e4572e", height: 0.4 });
  const layers = [["#1b6f8f", 0.36, 0.1], ["#0e5278", 0.52, 0.14], ["#083a60", 0.68, 0.18], ["#04233f", 0.85, 0.2]] as const;
  layers.forEach(([color, level, tall], row) => {
    const step = (92 - row * 8) * u;
    const crest = new Path2D();
    const foam: [number, number, number][] = [];
    crest.moveTo(-step, h * 1.2);
    for (let x = -step + ((row * 37) % 60) * u; x < w + step; x += step) {
      const base = h * (level + 0.12);
      const top = h * (level - tall * (0.75 + random() * 0.6));
      // Sobe devagar, enrola na ponta e cai.
      crest.lineTo(x, base);
      crest.bezierCurveTo(x + step * 0.35, base, x + step * 0.42, top, x + step * 0.74, top);
      crest.bezierCurveTo(x + step * 0.98, top, x + step * 0.98, top + h * 0.17, x + step * 0.8, top + h * 0.17);
      crest.bezierCurveTo(x + step * 0.9, top + h * 0.1, x + step * 0.74, top + h * 0.08, x + step * 0.72, base);
      for (let i = 0; i < 11; i++) {
        const part = i / 10;
        foam.push([x + step * (0.46 + part * 0.46) + (random() - 0.5) * 3 * u, top + h * 0.17 * part ** 3 + (1 - part) ** 2 * h * tall * 0.4, (2 + random() * 3.4) * u]);
      }
    }
    crest.lineTo(w + step, h * 1.2);
    b.faint(0.45, () => b.at(0, -3 * u, 0, () => b.fill(crest, { color: "#021526" })));
    b.fill(crest, { color, height: 0.42 + row * 0.13, rough: 0.2, metal: 0.25 });
    b.inside(crest, () => {
      for (let i = 1; i < 5; i++) b.faint(0.5, () => b.at(0, i * 5.5 * u, 0, () => b.stroke(crest, 0.9 * u, { color: row % 2 ? "#3aa3b8" : "#8fd8d6" })));
    });
    b.stroke(crest, 1.8 * u, { color: "#f2f7f3", height: 0.55 + row * 0.13, rough: 0.5 });
    for (const [x, y, size] of foam) {
      b.fill((p) => p.arc(x, y, size, 0, TAU), { color: "#f7faf6", height: 0.6 + row * 0.12, rough: 0.6 });
      if (random() < 0.5) b.fill((p) => p.arc(x + (random() - 0.2) * 14 * u, y - random() * 11 * u, size * 0.35, 0, TAU), { color: "#f7faf6" });
    }
  });
};

/** Fim de tarde na orla: sol listrado, palmeiras e a grade acesa. */
export const neon: Paint = (b) => {
  const { u, w, h, focus } = b;
  const random = seeded(86);
  const line = h * 0.66;
  b.base({ color: b.down([0, "#12052e"], [0.35, "#5a0f73"], [0.6, "#e0247e"], [0.67, "#ff7a45"], [0.68, "#14062f"], [1, "#08021a"]), rough: 0.25, metal: 0.35 });
  for (let i = 0; i < w / (7 * u); i++) b.fill((p) => p.arc(random() * w, random() * h * 0.4, (0.35 + random() * 0.7) * u, 0, TAU), { color: "#ffe9ff", glow: "#c9a6ff" });
  for (const x of [focus, focus + 430 * u, focus - 430 * u]) {
    b.haze(x, line, 95 * u, "255,60,150", 0.55, true);
    b.inside((p) => p.rect(0, 0, w, line), () => {
      const tone = b.color.createLinearGradient(0, h * 0.12, 0, line);
      tone.addColorStop(0, "#fff08a");
      tone.addColorStop(0.5, "#ff9b3d");
      tone.addColorStop(1, "#ff2e88");
      b.fill((p) => p.arc(x, line - 4 * u, 47 * u, 0, TAU), { color: tone, glow: "#ff7a3c", height: 0.56, rough: 0.25 });
      for (let i = 0; i < 6; i++) b.rect(x - 50 * u, line - (5 + i * 7.4) * u, 100 * u, (4.4 - i * 0.62) * u, { color: "#c01f7c", glow: "#3d0a2c", height: 0.45 });
    });
    for (const [at, tall, lean] of [[-92, 58, 10], [-74, 40, -7], [70, 50, -9], [92, 62, 8], [108, 38, 6]] as const) {
      const [px, top] = [x + at * u, line - tall * u];
      b.stroke((p) => { p.moveTo(px, line + 2 * u); p.quadraticCurveTo(px, line - tall * 0.5 * u, px + lean * u, top); }, 2.6 * u, { color: "#0a0218", height: 0.6 });
      for (let i = 0; i < 8; i++) {
        const turn = Math.PI * (0.94 + i * 0.16);
        const [ex, ey] = [px + lean * u + Math.cos(turn) * 19 * u, top + Math.sin(turn) * 12 * u + 7 * u];
        b.fill((p) => { p.moveTo(px + lean * u, top); p.quadraticCurveTo(px + lean * u + Math.cos(turn) * 13 * u, top + Math.sin(turn) * 17 * u - 3 * u, ex, ey); p.quadraticCurveTo(px + lean * u + Math.cos(turn) * 9 * u, top + Math.sin(turn) * 8 * u, px + lean * u, top); }, { color: "#0a0218", height: 0.6 });
      }
    }
    // A grade foge para o sol.
    b.inside((p) => p.rect(0, line, w, h - line), () => {
      for (let i = -26; i <= 26; i++) b.stroke((p) => { p.moveTo(x + i * 7 * u, line); p.lineTo(x + i * 34 * u, h * 1.05); }, 0.9 * u, { color: "#2fe9ff", glow: "#19b8e0" });
    });
  }
  for (const y of [0, 0.05, 0.13, 0.25, 0.43, 0.68]) b.rect(0, line + y * (h - line) * 1.45, w, 1.1 * u, { color: "#2fe9ff", glow: "#19b8e0" });
  b.rect(0, line - 0.8 * u, w, 1.8 * u, { color: "#ffd9f2", glow: "#ff6fc8" });
};

/** Camuflagem digital fosca, bem usada. */
export const camuflagem: Paint = (b) => {
  const { u, w, h } = b;
  const random = seeded(19);
  const dot = 4 * u;
  const [cols, rows] = [Math.ceil(w / dot), Math.ceil(h / dot)];
  b.base({ color: "#5d6040", rough: 0.88, height: 0.5 });
  for (const [color, count, long] of [["#7d7650", 9, 60], ["#363b24", 12, 70], ["#8f8560", 6, 34], ["#1a1d13", 9, 44]] as const)
    for (let i = 0; i < (count * w) / (330 * u); i++) {
      let [x, y] = [random() * cols, random() * rows];
      for (let j = 0; j < long; j++) {
        b.rect(Math.floor(x) * dot, Math.floor(y) * dot, dot * (1 + Math.floor(random() * 4)), dot, { color });
        x += random() * 6 - 3;
        y += random() * 2.6 - 1.3;
      }
    }
  along(b, 210, (x) => b.seam((p) => { p.moveTo(x, 0); p.lineTo(x, h); }, 1.6 * u), 130);
  b.grain(0.13, 9, 1.3);
  b.wear(1.5, 23, "176,178,170");
};

/** Massa frita com bolhas, e queijo escorrendo. */
export const pastel: Paint = (b) => {
  const { u, w, h } = b;
  const random = seeded(42);
  b.base({ color: b.down([0, "#c9771c"], [0.6, "#b8621a"], [1, "#86400d"]), rough: 0.5, height: 0.3 });
  for (let i = 0; i < w / (2.2 * u); i++) {
    const [x, y, size] = [random() * w, random() * h, (3 + random() ** 2 * 17) * u];
    b.haze(x, y, size * 1.15, "110,46,6", 0.5);
    b.haze(x - size * 0.2, y - size * 0.25, size * 0.8, random() < 0.7 ? "240,172,72" : "255,205,120", 0.6);
    b.dome(x, y, size, 0.55);
    if (random() < 0.16) b.haze(x + size * 0.3, y + size * 0.3, size * 0.7, "70,24,2", 0.55);
  }
  // A borda apertada com garfo.
  along(b, 9, (x) => {
    b.stroke((p) => { p.moveTo(x, h * 0.9); p.lineTo(x + 1.5 * u, h); }, 3 * u, { color: "rgba(88,36,4,.75)", height: 0.12, rough: 0.6 });
  });
  b.stroke((p) => { p.moveTo(0, h * 0.885); p.lineTo(w, h * 0.885); }, 1.6 * u, { color: "rgba(80,32,4,.7)", height: 0.15 });
  const cheese = new Path2D();
  const drops: [number, number, number][] = [];
  cheese.moveTo(-10 * u, -10 * u);
  cheese.lineTo(-10 * u, h * 0.16);
  for (let x = -10 * u; x < w + 20 * u;) {
    const wide = (12 + random() * 20) * u;
    const down = h * (random() < 0.4 ? 0.42 + random() * 0.3 : 0.2 + random() * 0.14);
    const gap = (6 + random() * 14) * u;
    cheese.bezierCurveTo(x + wide * 0.12, h * 0.2, x, down, x + wide * 0.5, down);
    cheese.bezierCurveTo(x + wide, down, x + wide * 0.88, h * 0.2, x + wide + gap * 0.5, h * 0.14);
    cheese.lineTo(x + wide + gap, h * 0.15);
    drops.push([x + wide * 0.5, down, wide]);
    x += wide + gap;
  }
  cheese.lineTo(w + 20 * u, -10 * u);
  b.at(0, 3 * u, 0, () => b.fill(cheese, { color: "rgba(70,26,2,.55)" }));
  b.fill(cheese, { color: b.down([0, "#ffcf3f"], [0.5, "#f7ac12"], [1, "#e48a05"]), height: 0.72, rough: 0.14 });
  b.inside(cheese, () => {
    b.stroke(cheese, 5 * u, { color: "rgba(214,120,4,.55)", height: 0.6, rough: 0.14 });
    for (const [x, y, wide] of drops) {
      b.dome(x, y - wide * 0.4, wide * 0.6, 0.24);
      b.haze(x - wide * 0.16, y - wide * 0.55, wide * 0.24, "255,250,220", 0.9);
    }
  });
};

/** Escamas de metal com brasa por baixo, e um olho que encara. */
export const dragao: Paint = (b) => {
  const { u, w, h, focus } = b;
  const random = seeded(9);
  b.base({ color: "#2a0402", rough: 0.5, height: 0.1, glow: b.along([0, "#5a1200"], [0.5, "#ff4a08"], [1, "#5a1200"]) });
  const [cw, ch] = [27 * u, 17 * u];
  for (let row = -1; row < h / ch + 1; row++)
    for (let col = -1; col < w / cw + 2; col++) {
      const [x, y] = [(col + (row % 2 ? 0.5 : 0)) * cw, row * ch];
      const heat = 0.5 + 0.5 * Math.sin((x / w) * TAU * 1.5 - 1) + (random() - 0.5) * 0.35;
      const mixed = (from: number[], to: number[]) => `rgb(${from.map((value, i) => Math.round(value + (to[i] - value) * Math.min(1, Math.max(0, heat)))).join(",")})`;
      const tone = b.color.createLinearGradient(0, y, 0, y + ch * 1.75);
      tone.addColorStop(0, mixed([44, 4, 6], [96, 26, 4]));
      tone.addColorStop(0.6, mixed([134, 14, 14], [214, 116, 18]));
      tone.addColorStop(1, mixed([196, 40, 24], [255, 214, 104]));
      const scale = new Path2D();
      scale.moveTo(x - cw * 0.47, y);
      scale.bezierCurveTo(x - cw * 0.47, y + ch, x - cw * 0.2, y + ch * 1.35, x, y + ch * 1.78);
      scale.bezierCurveTo(x + cw * 0.2, y + ch * 1.35, x + cw * 0.47, y + ch, x + cw * 0.47, y);
      b.fill(scale, { color: tone, height: 0.45, rough: 0.26, metal: 0.92 });
      b.inside(scale, () => {
        b.dome(x, y + ch * 0.95, cw * 0.46, 0.4);
        b.stroke((p) => { p.moveTo(x, y + ch * 0.3); p.lineTo(x, y + ch * 1.6); }, 1.1 * u, { color: "rgba(255,236,170,.35)", height: 0.92, rough: 0.2, metal: 1 });
      });
    }
  {
    const [x, y] = [focus, h * 0.54];
    const lid = (size: number) => (p: Path2D) => { p.moveTo(x - 46 * u * size, y + 7 * u * size); p.quadraticCurveTo(x - 6 * u, y - 37 * u * size, x + 44 * u * size, y - 8 * u * size); p.quadraticCurveTo(x + 6 * u, y + 32 * u * size, x - 46 * u * size, y + 7 * u * size); };
    b.fill(lid(1.32), { color: "#1d0303", height: 0.8, rough: 0.4, metal: 0.5 });
    b.stroke(lid(1.32), 2.4 * u, { color: "#e39a2e", height: 0.95, rough: 0.25, metal: 1 });
    b.fill(lid(1), { color: "#ffb21c", glow: "#ff8a00", height: 0.6, rough: 0.08 });
    b.inside(lid(1), () => {
      b.haze(x, y, 34 * u, "255,60,0", 0.9, true);
      b.haze(x, y, 16 * u, "255,240,120", 1, true);
      for (let i = 0; i < 26; i++) { const turn = (i / 26) * TAU; b.stroke((p) => { p.moveTo(x + Math.cos(turn) * 6 * u, y + Math.sin(turn) * 6 * u); p.lineTo(x + Math.cos(turn) * 26 * u, y + Math.sin(turn) * 26 * u); }, 0.7 * u, { color: "rgba(140,20,0,.5)", glow: "rgba(120,16,0,.6)" }); }
      b.fill((p) => p.ellipse(x, y, 3.8 * u, 22 * u, 0.08, 0, TAU), { color: "#0a0000", rough: 0.05 });
      b.fill((p) => p.ellipse(x - 9 * u, y - 9 * u, 4 * u, 2.6 * u, -0.5, 0, TAU), { color: "#fffbe8", glow: "#fff4c8" });
    });
  }
};

const SESSION = [
  "$ ssh natan@alvo", "$ sudo pacman -S mira", "alvo 01/20 .... ok 212ms", "$ git push --force", "rejeitado: sem coragem",
  "$ tail -f /var/log/headshot", "SELECT * FROM alvos;", "20 rows in set (0.41 s)", "while (vivo) { atira(); }", "$ chmod +x ./rush_b.sh",
  "segfault em 0x7355608", "$ docker compose up -d", "$ rm -rf ./desculpas", "0 erros, 0 avisos", "$ exit",
];
/** Um monitor de fósforo verde, com uma sessão de verdade correndo. */
export const terminal: Paint = (b) => {
  const { u, w, h, focus } = b;
  const random = seeded(7);
  b.base({ color: "#020805", rough: 0.35, height: 0.5, glow: "#010804" });
  const size = 10.5 * u;
  const rows = 7;
  for (let row = 0; row < rows; row++) {
    let x = (4 - random() * 40) * u;
    while (x < w) {
      const text = SESSION[Math.floor(random() * SESSION.length)];
      const strong = text.startsWith("$");
      b.text(text, x, (row + 0.62) * (h / rows), size, { color: strong ? "#8dffab" : "#2f9e54", glow: strong ? "#46f57c" : "#14692f", height: 0.56, rough: 0.3 });
      x += (text.length + 3) * size * 0.61;
    }
  }
  // Onde o cursor pisca, e a janela em primeiro plano.
  const [x, y, wide, tall] = [focus - 71 * u, h * 0.22, 142 * u, 56 * u];
  b.fill((p) => p.roundRect(x - 2 * u, y - 2 * u, wide + 4 * u, tall + 4 * u, 3 * u), { color: "#000", height: 0.35 });
  b.fill((p) => p.roundRect(x, y, wide, tall, 2 * u), { color: "#04160b", glow: "#04200e", height: 0.62, rough: 0.2 });
  b.rect(x, y, wide, 10 * u, { color: "#5df58a", glow: "#33c765", height: 0.66 });
  for (let i = 0; i < 3; i++) b.fill((p) => p.arc(x + (6 + i * 7) * u, y + 5 * u, 2.1 * u, 0, TAU), { color: "#032411" });
  b.text("> headshot", x + 8 * u, y + 32 * u, 19 * u, { color: "#c8ffd6", glow: "#6dffa0" });
  b.rect(x + 126 * u, y + 23 * u, 9 * u, 18 * u, { color: "#c8ffd6", glow: "#6dffa0" });
  for (let line = 0; line < h; line += 2.4 * u) b.rect(0, line, w, 0.8 * u, { color: "rgba(0,0,0,.42)", glow: "rgba(0,0,0,.42)" });
};

/** Blocos de minério, em pixels grandes e lapidados. */
export const diamante: Paint = (b) => {
  const { w, h } = b;
  const random = seeded(64);
  const dot = h / 16;
  const face = [
    "wwwwwwwwwwwwwwwd", "wllllllllllllcsd", "wlwwcccccccclcsd", "wlwccccssscccssd", "wlccwwcccssccssd", "wlccwccccccsccsd", "wlcccccswccccssd", "wlccscccccccwcsd",
    "wlcsscccccwwccsd", "wlcssccccwwcccsd", "wlccccccwwcccssd", "wlcccsccccccscsd", "wlccccccccssscsd", "wlcccccccccccssd", "wcsssssssssssssd", "dddddddddddddddd",
  ];
  const tone: Record<string, [string, number]> = { w: ["#7ff0e6", 0.82], l: ["#2ad3cb", 0.72], c: ["#0c9ea3", 0.6], s: ["#066a78", 0.48], d: ["#02333f", 0.2] };
  b.base({ color: "#0c9ea3", rough: 0.12, height: 0.6 });
  for (let block = 0; block * 16 * dot < w; block++)
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const [color, height] = tone[face[y][x] ?? "d"];
        const shine = random() < 0.045 && "lc".includes(face[y][x]);
        b.rect((block * 16 + x) * dot, y * dot, dot + 0.6, dot + 0.6, { color: shine ? "#f2fffd" : color, height: height + random() * 0.07, rough: 0.12, metal: 0.15, ...(shine && { glow: "#7ffbf0" }) });
      }
};

/** Água-viva e plâncton, onde a luz não chega. */
export const abissal: Paint = (b) => {
  const { u, w, h } = b;
  const random = seeded(4546);
  b.base({ color: b.down([0, "#0a2350"], [0.5, "#050f2c"], [1, "#01030c"]), rough: 0.16, metal: 0.3, height: 0.4 });
  for (let i = 0; i < 22; i++) b.haze(random() * w, random() * h, (40 + random() * 70) * u, random() < 0.5 ? "12,60,120" : "50,10,90", 0.3);
  for (let i = 0; i < w / (3.4 * u); i++) b.haze(random() * w, random() * h, (1 + random() ** 3 * 6) * u, random() < 0.7 ? "80,240,255" : "255,100,215", 0.9, true);
  const jelly = (x: number, y: number, size: number, rgb: string, light: string) => {
    const s = size * u;
    b.haze(x, y, s * 2.4, rgb, 0.4, true);
    for (let i = 0; i < 9; i++) {
      const from = x + ((i - 4) / 4) * s * 0.8;
      const swing = (random() - 0.5) * s;
      b.faint(0.75, () => b.stroke((p) => { p.moveTo(from, y + s * 0.1); p.bezierCurveTo(from + swing, y + s * 0.9, from - swing, y + s * 1.5, from + swing * 0.7, y + s * (1.7 + random())); }, (0.7 + (i % 3) * 0.6) * u, { color: `rgb(${rgb})`, glow: `rgb(${rgb})` }));
    }
    const bell = new Path2D();
    bell.moveTo(x - s, y + s * 0.15);
    bell.bezierCurveTo(x - s, y - s * 1.15, x + s, y - s * 1.15, x + s, y + s * 0.15);
    for (let i = 4; i > -4; i--) bell.quadraticCurveTo(x + ((i - 0.5) / 4) * s, y + s * 0.36, x + ((i - 1) / 4) * s, y + s * 0.15);
    const tone = b.color.createRadialGradient(x, y - s * 0.2, 0, x, y - s * 0.2, s);
    tone.addColorStop(0, light);
    tone.addColorStop(0.55, `rgba(${rgb},.75)`);
    tone.addColorStop(1, `rgba(${rgb},.35)`);
    b.fill(bell, { color: tone, glow: tone, height: 0.7, rough: 0.08 });
    b.dome(x, y - s * 0.25, s * 0.8, 0.3);
    b.stroke(bell, 0.9 * u, { color: "#fff", glow: light, height: 0.75 });
    for (const turn of [-0.45, 0, 0.45]) b.stroke((p) => { p.moveTo(x + turn * s, y + s * 0.1); p.quadraticCurveTo(x + turn * s * 1.2, y - s * 0.4, x, y - s * 0.68); }, 0.7 * u, { color: "rgba(255,255,255,.55)", glow: `rgb(${rgb})` });
  };
  along(b, 150, (x, i) => jelly(x + random() * 30 * u, h * (0.3 + random() * 0.16), 19 + random() * 10, i % 2 ? "255,70,200" : "50,220,255", i % 2 ? "#ffc9f2" : "#d2fdff"), 70);
  along(b, 62, (x, i) => i % 3 && jelly(x, h * (0.18 + random() * 0.6), 5 + random() * 4, random() < 0.5 ? "120,110,255" : "50,220,255", "#e4ecff"), 20);
};

/** Metal de outro lugar, com um recado que ninguém traduziu. */
export const ovni: Paint = (b) => {
  const { u, w, h } = b;
  const random = seeded(51);
  b.base({ color: b.down([0, "#aab6c8"], [0.42, "#5f6b80"], [0.5, "#38425a"], [1, "#8290a8"]), rough: 0.14, metal: 1 });
  // Chapas em curva, como asa.
  along(b, 175, (x) => {
    const plate = (p: Path2D) => { p.moveTo(x, -5 * u); p.bezierCurveTo(x + 60 * u, h * 0.2, x + 60 * u, h * 0.8, x, h + 5 * u); p.lineTo(x + 34 * u, h + 5 * u); p.bezierCurveTo(x + 96 * u, h * 0.8, x + 96 * u, h * 0.2, x + 34 * u, -5 * u); p.closePath(); };
    b.fill(plate, { color: "#232b3b", height: 0.36, rough: 0.28, metal: 1 });
    b.seam(plate, 1.4 * u);
  }, -40);
  const groove = (p: Path2D) => p.roundRect(-20 * u, h * 0.36, w + 40 * u, 30 * u, 4 * u);
  b.fill(groove, { color: "#070b12", height: 0.12, rough: 0.35, metal: 0.4 });
  b.stroke(groove, 1.2 * u, { color: "#cfe0f2", height: 0.7, rough: 0.12, metal: 1 });
  along(b, 25, (x) => {
    const y = h * 0.51;
    const ink = { color: "#c9ffdb", glow: "#3dff94", height: 0.4 };
    const size = (6 + random() * 3) * u;
    b.haze(x, y, 15 * u, "40,255,140", 0.35, true);
    const kind = Math.floor(random() * 5);
    b.stroke((p) => {
      if (kind < 3) p.arc(x, y, size, random() * 6, random() * 2 + 3.6 + kind);
      if (kind !== 1) { p.moveTo(x + (random() - 0.5) * size, y - 9 * u); p.lineTo(x + (random() - 0.5) * size, y + 9 * u); }
      if (kind > 2) { p.moveTo(x - size, y + 5 * u); p.lineTo(x, y - 7 * u); p.lineTo(x + size, y + 5 * u); }
    }, 1.8 * u, ink);
    if (random() < 0.6) b.fill((p) => p.arc(x + (random() - 0.5) * 14 * u, y + (random() < 0.5 ? -9 : 9) * u, 1.6 * u, 0, TAU), ink);
  }, 12);
  along(b, 58, (x) => { b.fill((p) => p.arc(x, h * 0.86, 3.2 * u, 0, TAU), { color: "#e8fff0", glow: "#54ffa6", height: 0.7 }); b.haze(x, h * 0.86, 11 * u, "60,255,150", 0.5, true); }, 30);
};

/** Ouro polido, com arabescos gravados à mão sobre fundo preto. */
export const ouro: Paint = (b) => {
  const { u, w, h, focus } = b;
  b.base({ color: b.down([0, "#ffd766"], [0.5, "#dc9c1e"], [1, "#a9690a"]), rough: 0.16, metal: 1, height: 0.6 });
  const field = (p: Path2D) => p.rect(-9 * u, h * 0.17, w + 18 * u, h * 0.66);
  b.fill(field, { color: "#120c05", height: 0.22, rough: 0.6, metal: 0.4 });
  for (const y of [0.17, 0.83]) {
    b.stroke((p) => { p.moveTo(0, h * y); p.lineTo(w, h * y); }, 3 * u, { color: "#ffe08a", height: 0.85, rough: 0.12, metal: 1 });
    along(b, 8, (x) => b.dome(x, h * (y < 0.5 ? 0.085 : 0.915), 3.4 * u, 0.32));
  }
  const gold = { color: "#f3bd45", height: 0.72, rough: 0.18, metal: 1 };
  const shine = { color: "#fff0b8", height: 0.95, rough: 0.12, metal: 1 };
  const curl = (x: number, y: number, size: number, turn: number, side: number) => {
    const line = new Path2D();
    const points: [number, number][] = [];
    for (let i = 0; i <= 34; i++) {
      const part = i / 34;
      const radius = size * u * (1 - part * 0.86);
      const angle = turn + side * part * TAU * 1.35;
      points.push([x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * 0.92]);
    }
    points.forEach(([px, py], i) => (i ? line.lineTo(px, py) : line.moveTo(px, py)));
    b.stroke(line, 4 * u, gold);
    b.stroke(line, 1.2 * u, shine);
    for (let i = 3; i < 22; i += 5) {
      const [px, py] = points[i];
      const angle = turn + side * (i / 34) * TAU * 1.35;
      const leaf = (p: Path2D) => { p.moveTo(px, py); p.quadraticCurveTo(px + Math.cos(angle + side * 0.2) * 8 * u, py + Math.sin(angle + side * 0.2) * 8 * u, px + Math.cos(angle + side * 0.9) * 12 * u, py + Math.sin(angle + side * 0.9) * 12 * u); p.quadraticCurveTo(px + Math.cos(angle + side * 1.3) * 5 * u, py + Math.sin(angle + side * 1.3) * 5 * u, px, py); };
      b.fill(leaf, gold);
    }
    b.fill((p) => p.arc(...points[34], 3.4 * u, 0, TAU), shine);
  };
  b.inside(field, () =>
    along(b, 74, (x, i) => {
      const up = i % 2 ? 1 : -1;
      b.stroke((p) => { p.moveTo(x - 4 * u, h * (0.5 + up * 0.2)); p.bezierCurveTo(x + 24 * u, h * (0.5 + up * 0.32), x + 48 * u, h * (0.5 - up * 0.32), x + 78 * u, h * (0.5 - up * 0.2)); }, 3.4 * u, gold);
      curl(x + 18 * u, h * (0.5 - up * 0.06), 19, up * 1.7, up);
      curl(x + 56 * u, h * (0.5 + up * 0.1), 13, up * -1.4, -up);
    }),
  );
  const medal = [focus, h * 0.5] as const;
  b.fill((p) => p.arc(...medal, 29 * u, 0, TAU), { color: "#e9ab30", height: 0.8, rough: 0.16, metal: 1 });
  b.stroke((p) => p.arc(...medal, 24 * u, 0, TAU), 1.6 * u, { color: "#7a4a06", height: 0.45, rough: 0.5, metal: 0.8 });
  b.fill((p) => { for (let i = 0; i < 10; i++) { const radius = (i % 2 ? 7.5 : 18) * u; const turn = (i / 10) * TAU - Math.PI / 2; p.lineTo(medal[0] + Math.cos(turn) * radius, medal[1] + Math.sin(turn) * radius); } }, { color: "#5c3604", height: 0.4, rough: 0.4, metal: 0.9 });
};

/** Explosivo embrulhado, fita, fios e o visor contando. */
export const desarme: Paint = (b) => {
  const { u, w, h, focus } = b;
  const random = seeded(7355608);
  b.base({ color: b.down([0, "#a87b41"], [0.7, "#8a5f2c"], [1, "#5f3f1a"]), rough: 0.82, height: 0.55 });
  for (let i = 0; i < w / (1.6 * u); i++) b.faint(0.05 + random() * 0.14, () => b.rect(random() * w, random() * h, (6 + random() * 40) * u, 0.7 * u, { color: random() < 0.5 ? "#f0d29c" : "#3a230a" }));
  along(b, 118, (x) => {
    b.seam((p) => { p.moveTo(x, 0); p.lineTo(x, h); }, 2.2 * u);
    b.text("C-4", x + 14 * u, h * 0.84, 15 * u, { color: "#3a230a", height: 0.5, rough: 0.9 });
  }, 4);
  along(b, 236, (x) => {
    b.rect(x, 0, 24 * u, h, { color: "#101216", height: 0.72, rough: 0.34 });
    for (let i = 0; i < 6; i++) b.stroke((p) => { p.moveTo(x + (2 + i * 4) * u, -2 * u); p.quadraticCurveTo(x + (4 + i * 4 + random() * 3) * u, h * 0.5, x + (1 + i * 4) * u, h + 2 * u); }, 0.7 * u, { color: "#2c3038", height: 0.85, rough: 0.25 });
  }, 90);
  const [x, y] = [focus - 61 * u, h * 0.25];
  for (const [color, light, lane, wave] of [["#c21f1a", "#ff7a6c", 0.16, 0], ["#1a4fd0", "#7fa6ff", 0.24, 2], ["#d8b11a", "#fff0a0", 0.72, 4]] as const) {
    const wire = new Path2D();
    wire.moveTo(-9, h * lane);
    for (let at = 0; at <= w + 20 * u; at += 6 * u) wire.lineTo(at, h * lane + Math.sin(at / (34 * u) + wave) * 6 * u);
    b.at(0, 2.4 * u, 0, () => b.stroke(wire, 5 * u, { color: "rgba(20,10,0,.5)" }));
    b.stroke(wire, 5 * u, { color, height: 0.86, rough: 0.28 });
    b.at(0, -1 * u, 0, () => b.stroke(wire, 1.1 * u, { color: light }));
  }
  b.fill((p) => p.roundRect(x - 7 * u, y - 8 * u, 137 * u, 66 * u, 5 * u), { color: "#1d2026", height: 0.88, rough: 0.5 });
  for (const [bx, by] of [[-2, -3], [125, -3], [-2, 53], [125, 53]]) b.bolt(x + bx * u, y + by * u, 1.9 * u, { color: "#8b929c" });
  b.fill((p) => p.roundRect(x + 5 * u, y + 2 * u, 113 * u, 40 * u, 2 * u), { color: "#160403", glow: "#1c0402", height: 0.7, rough: 0.12 });
  b.text("8888888", x + 9 * u, y + 23 * u, 25 * u, { color: "#3a0b08", glow: "#2a0604" });
  b.text("7355608", x + 9 * u, y + 23 * u, 25 * u, { color: "#ff5a48", glow: "#ff2414" });
  for (let i = 0; i < 6; i++) b.fill((p) => p.roundRect(x + (46 + i * 12) * u, y + 46 * u, 9 * u, 8 * u, 1.4 * u), { color: "#454b56", height: 1, rough: 0.5 });
  for (const [at, on] of [[12, true], [22, false], [32, false]] as const) b.fill((p) => p.arc(x + at * u, y + 50 * u, 2.4 * u, 0, TAU), on ? { color: "#ff6a50", glow: "#ff2a10" } : { color: "#3a0b08" });
  b.wear(0.25, 31, "226,190,132");
};

/** Serra ao entardecer, vista pela luneta. */
export const horizonte: Paint = (b) => {
  const { u, w, h, focus } = b;
  const random = seeded(1000);
  b.base({ color: b.down([0, "#20335c"], [0.28, "#8a4a6a"], [0.5, "#f0843c"], [0.66, "#ffc46a"], [1, "#ffdf9a"]), rough: 0.55, height: 0.3 });
  const sun = focus;
  b.haze(sun, h * 0.5, 120 * u, "255,236,170", 0.8);
  b.fill((p) => p.arc(sun, h * 0.5, 15 * u, 0, TAU), { color: "#fff6d2", glow: "#ffb050", height: 0.32 });
  for (let i = 0; i < w / (60 * u); i++) { const [x, y] = [random() * w, h * (0.08 + random() * 0.3)]; b.faint(0.3 + random() * 0.3, () => b.fill((p) => p.ellipse(x, y, (20 + random() * 44) * u, (1.2 + random() * 2.4) * u, 0, 0, TAU), { color: random() < 0.5 ? "#ffb385" : "#5b3f6b" })); }
  for (const [color, light, level, rough, step] of [["#a35a55", "#d98a68", 0.52, 22, 30], ["#6d3f4a", "#a55d55", 0.64, 26, 24], ["#3b2c38", "#6b4246", 0.78, 22, 18], ["#15181a", "#2c2f2a", 0.92, 12, 9]] as const) {
    const ridge: [number, number][] = [];
    for (let x = -step * u; x < w + step * 2 * u; x += step * u) ridge.push([x, h * level - random() * rough * u]);
    const land = new Path2D();
    land.moveTo(-step * u, h * 1.1);
    ridge.forEach((point) => land.lineTo(...point));
    land.lineTo(w + step * 2 * u, h * 1.1);
    b.fill(land, { color, height: 0.3 + level * 0.5, rough: 0.7 });
    // O lado que ainda pega sol.
    ridge.forEach(([x, y], i) => { const next = ridge[i + 1]; if (next && next[1] > y) b.faint(0.6, () => b.fill((p) => { p.moveTo(x, y); p.lineTo(...next); p.lineTo(x + step * 0.3 * u, y + rough * 0.9 * u); }, { color: light })); });
  }
  along(b, 13, (x) => { const tall = (7 + random() * 13) * u; const [at, foot] = [x + random() * 8 * u, h * 0.93]; for (let i = 0; i < 3; i++) b.fill((p) => { p.moveTo(at, foot - tall * (1 - i * 0.24)); p.lineTo(at - tall * (0.14 + i * 0.09), foot - tall * (0.5 - i * 0.24)); p.lineTo(at + tall * (0.14 + i * 0.09), foot - tall * (0.5 - i * 0.24)); }, { color: "#0b0e0e", height: 0.8, rough: 0.8 }); });
  const [cx, cy, ring] = [sun, h * 0.5, 41 * u];
  const ink = { color: "#0a0c0e", height: 0.85, rough: 0.4 };
  b.stroke((p) => p.arc(cx, cy, ring, 0, TAU), 2.6 * u, ink);
  b.stroke((p) => { p.moveTo(cx - ring, cy); p.lineTo(cx + ring, cy); p.moveTo(cx, cy - ring); p.lineTo(cx, cy + ring); }, 0.9 * u, ink);
  for (let i = -4; i <= 4; i++) b.stroke((p) => { p.moveTo(cx + i * 8 * u, cy - 2.4 * u); p.lineTo(cx + i * 8 * u, cy + 2.4 * u); if (i > 0) { p.moveTo(cx - (7 - i) * u, cy + i * 8 * u); p.lineTo(cx + (7 - i) * u, cy + i * 8 * u); } }, 0.9 * u, ink);
  b.fill((p) => p.arc(cx, cy, 1.7 * u, 0, TAU), { color: "#ff3a1c", glow: "#ff2a10" });
  for (let i = 0; i < w / (90 * u); i++) { const [x, y] = [random() * w, h * (0.14 + random() * 0.24)]; b.stroke((p) => { p.moveTo(x - 5 * u, y - 2 * u); p.quadraticCurveTo(x - 2 * u, y - 3 * u, x, y); p.quadraticCurveTo(x + 2 * u, y - 3 * u, x + 5 * u, y - 2 * u); }, 1 * u, { color: "#1b1a28" }); }
  b.grain(0.06, 13);
  b.wear(0.3, 41, "232,206,170");
};

const FACES = [
  [".##....##.", ".##....##.", "..........", "...####..."],
  [".##....##.", "#..#..#..#", "..#....#..", "...####..."],
  [".##....##.", ".##....##.", "....##....", "....##...."],
];
/** A carcaça do Pipo, com as telas dele acesas. */
export const pipo: Paint = (b) => {
  const { u, w, h, focus } = b;
  b.base({ color: b.down([0, "#f08a2a"], [0.5, "#dd6a12"], [1, "#a8470a"]), rough: 0.3, height: 0.6 });
  b.rect(0, h * 0.86, w, h * 0.14, { color: "#17171c", height: 0.4, rough: 0.55 });
  b.seam((p) => { p.moveTo(0, h * 0.86); p.lineTo(w, h * 0.86); });
  b.rect(0, h * 0.8, w, 2.6 * u, { color: "#fff1df", height: 0.62 });
  const dot = 5.1 * u;
  along(b, 172, (x, i) => {
    const [px, py] = [x, h * 0.18];
    const screen = (p: Path2D) => p.roundRect(px, py, dot * 14, dot * 10, dot * 1.7);
    b.at(0, 1.6 * u, 0, () => b.fill((p) => p.roundRect(px - 4 * u, py - 4 * u, dot * 14 + 8 * u, dot * 10 + 8 * u, dot * 2.2), { color: "rgba(60,20,0,.6)" }));
    b.fill((p) => p.roundRect(px - 4 * u, py - 4 * u, dot * 14 + 8 * u, dot * 10 + 8 * u, dot * 2.2), { color: "#26262d", height: 0.85, rough: 0.4 });
    b.fill(screen, { color: "#060609", height: 0.55, rough: 0.06 });
    FACES[(i + 2) % 3].forEach((row, r) =>
      [...row].forEach((on, c) => b.fill((p) => p.roundRect(px + (c + 2) * dot + 0.5 * u, py + (r + 3) * dot + 0.5 * u, dot - u, dot - u, u), on === "#" ? { color: "#fff6ec", glow: "#ffd9ae" } : { color: "#15151a" })),
    );
    b.inside(screen, () => b.fill((p) => { p.moveTo(px + dot * 8, py); p.lineTo(px + dot * 11, py); p.lineTo(px + dot * 6, py + dot * 10); p.lineTo(px + dot * 3, py + dot * 10); }, { color: "rgba(255,255,255,.05)" }));
    // Alto-falante e parafusos entre uma tela e outra.
    const mid = px + dot * 14 + 50 * u;
    for (let k = 0; k < 5; k++) b.fill((p) => p.roundRect(mid - 22 * u + k * 9 * u, h * 0.3, 4 * u, 34 * u, 2 * u), { color: "#3a1702", height: 0.1, rough: 0.7 });
    for (const [bx, by] of [[-33, 0.2], [33, 0.2], [-33, 0.68], [33, 0.68]]) b.bolt(mid + bx * u, h * by, 2.6 * u, { color: "#c9ccd4" });
    b.seam((p) => { p.moveTo(mid - 40 * u, 0); p.lineTo(mid - 40 * u, h * 0.8); p.moveTo(mid + 40 * u, 0); p.lineTo(mid + 40 * u, h * 0.8); });
  }, ((focus / u - 36) % 172) - 172);
  b.wear(0.22, 61, "255,206,160");
};

/** Bala de açúcar torcida, com neve por cima e um cordão de luzes. */
export const natal: Paint = (b) => {
  const { u, w, h } = b;
  const random = seeded(25);
  b.base({ color: b.down([0, "#ffffff"], [1, "#d5d9e2"]), rough: 0.12, height: 0.45 });
  const band = (x: number, wide: number, color: string, light?: string) => {
    const stripe = (p: Path2D) => { p.moveTo(x, h * 1.05); p.bezierCurveTo(x + 22 * u, h * 0.7, x + 34 * u, h * 0.3, x + 62 * u, -h * 0.05); p.lineTo(x + (62 + wide) * u, -h * 0.05); p.bezierCurveTo(x + (34 + wide) * u, h * 0.3, x + (22 + wide) * u, h * 0.7, x + wide * u, h * 1.05); };
    b.fill(stripe, { color, height: 0.7, rough: 0.1 });
    if (light) b.inside(stripe, () => b.at(4 * u, 0, 0, () => b.stroke((p) => { p.moveTo(x, h * 1.05); p.bezierCurveTo(x + 22 * u, h * 0.7, x + 34 * u, h * 0.3, x + 62 * u, -h * 0.05); }, 3 * u, { color: light })));
  };
  along(b, 74, (x) => {
    band(x, 36, "#b80d1d", "rgba(255,130,130,.7)");
    band(x + 46 * u, 6, "#0f6b38");
  }, -80);
  // O fio do pisca, com as luzes penduradas.
  const at = (x: number) => h * 0.64 + Math.sin(x / (30 * u)) * 9 * u;
  b.stroke((p) => { p.moveTo(-9, at(-9)); for (let x = 0; x < w + 9; x += 5 * u) p.lineTo(x, at(x)); }, 2 * u, { color: "#0b2916", height: 0.85, rough: 0.5 });
  along(b, 27, (x, i) => {
    const [color, glow, rgb] = [["#ffe27a", "#ffc21a", "255,200,60"], ["#8affb0", "#1fe070", "60,255,130"], ["#8ec9ff", "#2f8dff", "70,150,255"], ["#ff9a8a", "#ff3a20", "255,80,50"]][i % 4];
    const y = at(x) + 6 * u;
    b.haze(x, y + 3 * u, 17 * u, rgb, 0.55, true);
    b.rect(x - 1.8 * u, y - 4 * u, 3.6 * u, 4 * u, { color: "#0b2916", height: 0.9 });
    b.fill((p) => p.ellipse(x, y + 4.5 * u, 3.7 * u, 6 * u, 0, 0, TAU), { color, glow, height: 0.95, rough: 0.08 });
  }, 10);
  const snow = new Path2D();
  snow.moveTo(-9, -9);
  snow.lineTo(-9, h * 0.2);
  for (let x = -9; x < w + 9;) { const wide = (16 + random() * 26) * u; const down = h * (0.15 + random() * 0.17); snow.bezierCurveTo(x + wide * 0.1, down + 6 * u, x + wide * 0.9, down + 6 * u, x + wide, h * (0.12 + random() * 0.05)); x += wide; }
  snow.lineTo(w + 9, -9);
  b.at(0, 2.6 * u, 0, () => b.fill(snow, { color: "rgba(40,60,100,.45)" }));
  b.fill(snow, { color: b.down([0, "#ffffff"], [0.3, "#dbe8f8"]), height: 0.85, rough: 0.8 });
  for (let i = 0; i < w / (5 * u); i++) b.dome(random() * w, random() * h * 0.16, (3 + random() * 6) * u, 0.12);
};

/** Meia-noite: fogos dourados na laca preta. */
export const reveillon: Paint = (b) => {
  const { u, w, h, focus } = b;
  const random = seeded(2027);
  b.base({ color: b.down([0, "#0b0f22"], [0.7, "#05060d"], [1, "#0d0a12"]), rough: 0.1, metal: 0.3, height: 0.4 });
  const burst = (x: number, y: number, size: number, rgb: string, light: string) => {
    b.haze(x, y, size * 1.3 * u, rgb, 0.4, true);
    const rays = Math.round(16 + size * 0.45);
    for (let i = 0; i < rays; i++) {
      const turn = (i / rays) * TAU + random() * 0.12;
      const long = size * (0.72 + random() * 0.34) * u;
      const [ex, ey] = [x + Math.cos(turn) * long, y + Math.sin(turn) * long + long * 0.12];
      const tail = b.color.createLinearGradient(x, y, ex, ey);
      tail.addColorStop(0, `rgba(${rgb},0)`);
      tail.addColorStop(0.35, `rgba(${rgb},.75)`);
      tail.addColorStop(1, light);
      b.stroke((p) => { p.moveTo(x + Math.cos(turn) * long * 0.14, y + Math.sin(turn) * long * 0.14); p.quadraticCurveTo(x + Math.cos(turn) * long * 0.6, y + Math.sin(turn) * long * 0.58, ex, ey); }, 1.15 * u, { color: tail, glow: tail, height: 0.75, rough: 0.2, metal: 1 });
      b.fill((p) => p.arc(ex, ey, (1 + random() * 1.1) * u, 0, TAU), { color: light, glow: light, height: 0.8, rough: 0.2, metal: 1 });
    }
    b.haze(x, y, size * 0.2 * u, "255,250,225", 0.7, true);
  };
  const tones = [["255,190,70", "#ffe9ac"], ["255,120,170", "#ffd3e4"], ["255,214,120", "#fff6d8"], ["120,190,255", "#d8ecff"]];
  along(b, 47, (x, i) => { const [rgb, light] = tones[(i * 3) % 4]; burst(x + (random() - 0.5) * 20 * u, h * (0.2 + random() * 0.5), 12 + random() * 14, rgb, light); }, 20);
  along(b, 168, (x, i) => { const [rgb, light] = tones[i % 2 ? 2 : 0]; burst(focus + x - 336 * u, h * (0.38 + random() * 0.12), 46 + random() * 10, rgb, light); });
  // Papel dourado que já caiu.
  for (let i = 0; i < w / (1.5 * u); i++) {
    const y = h * (1 - random() ** 2.4 * 0.42);
    const color = ["#ffcf5a", "#c98d1f", "#fff0c0", "#e6e9f2"][Math.floor(random() * 4)];
    b.at(random() * w, y, random() * 3, () => b.rect(-2 * u, -u, (1.6 + random() * 3) * u, (1 + random() * 1.2) * u, { color, height: 0.5 + random() * 0.45, rough: 0.22, metal: 1 }));
  }
};
