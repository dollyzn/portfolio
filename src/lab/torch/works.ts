import { FINDS, GRAPES, HOME, WALL, WORKS, type Pose, type WorkId } from "./museum";

/** Quantos pontos de imagem por unidade da parede. */
export const GRAIN = 1.25;
export type Titles = Record<WorkId, string> & { home: string };

type Paint = CanvasRenderingContext2D;
const canvasOf = (width: number, height: number) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(width), height: Math.round(height) });
  return canvas.getContext("2d", { willReadFrequently: true })!;
};
/** Sempre a mesma sorte: o museu é igual para todo mundo. */
function luck(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/**
 * Repinta um esboço com pinceladas, das largas às finas, como tinta a óleo. O relevo de
 * cada uma vai para o mapa de alturas: com a luz de lado, ele aparece.
 */
function oil(sketch: Paint, to: Paint, relief: Paint, x: number, y: number, seed: number, flow: (x: number, y: number) => number, fine = 1) {
  const { width, height } = sketch.canvas;
  const { data } = sketch.getImageData(0, 0, width, height);
  const random = luck(seed);
  for (const sheet of [to, relief]) {
    sheet.save();
    sheet.beginPath();
    sheet.rect(x, y, width, height);
    sheet.clip();
    sheet.lineCap = "round";
  }
  to.drawImage(sketch.canvas, x, y);
  relief.fillStyle = "rgb(108 26 0)";
  relief.fillRect(x, y, width, height);
  for (const [size, gap, strength] of [[13, 9, 0.85], [7, 6, 0.8], [3.2 * fine, 4.2 * fine, 0.78]]) {
    for (let count = (width * height) / (gap * gap); count > 0; count--) {
      const [px, py] = [random() * width, random() * height];
      const at = (Math.floor(py) * width + Math.floor(px)) * 4;
      const angle = flow(px / width, py / height) + (random() - 0.5) * 0.7;
      const long = size * (size > 5 ? 1.2 + random() * 1.6 : 0.8 + random() * 1.1);
      const [dx, dy] = [Math.cos(angle) * long, Math.sin(angle) * long];
      const shift = (random() - 0.5) * 26;
      to.strokeStyle = `rgb(${data[at] + shift} ${data[at + 1] + shift * 0.9} ${data[at + 2] + shift * 0.8} / ${strength})`;
      to.lineWidth = relief.lineWidth = size * (0.7 + random() * 0.6);
      const high = 98 + random() * 24;
      relief.strokeStyle = `rgb(${high} 26 0 / 0.55)`;
      for (const sheet of [to, relief]) {
        sheet.beginPath();
        sheet.moveTo(x + px - dx / 2, y + py - dy / 2);
        sheet.quadraticCurveTo(x + px + dy * 0.12, y + py - dx * 0.12, x + px + dx / 2, y + py + dy / 2);
        sheet.stroke();
      }
    }
  }
  // Um último véu do esboço firma os contornos que a tinta comeu.
  to.globalAlpha = 0.36;
  to.drawImage(sketch.canvas, x, y);
  to.globalAlpha = 1;
  to.restore();
  relief.restore();
}

const fill = (paint: Paint, colour: string | CanvasGradient, path: string | Path2D) => {
  paint.fillStyle = colour;
  paint.fill(typeof path === "string" ? new Path2D(path) : path);
};
const blend = (paint: Paint, from: [number, number], to: [number, number], stops: string[]) => {
  const made = paint.createLinearGradient(...from, ...to);
  stops.forEach((stop, at) => made.addColorStop(at / (stops.length - 1), stop));
  return made;
};
const ball = (paint: Paint, x: number, y: number, radius: number, stops: string[], lit = 0.35) => {
  const made = paint.createRadialGradient(x - radius * lit, y - radius * lit, radius * 0.05, x, y, radius);
  stops.forEach((stop, at) => made.addColorStop(at / (stops.length - 1), stop));
  paint.fillStyle = made;
  paint.beginPath();
  paint.arc(x, y, radius, 0, Math.PI * 2);
  paint.fill();
};

/** Uma senhora de gola branca. Os olhos ficam de fora: eles seguem a luz. */
function sitter(paint: Paint) {
  fill(paint, blend(paint, [0, 0], [300, 400], ["#4b3a24", "#2b2117", "#15100c"]), "M0 0h300v400H0z");
  fill(paint, blend(paint, [60, 260], [240, 400], ["#3d2c4e", "#1d1428"]), "M10 400C14 318 62 284 116 270h72c58 14 98 48 104 130Z");
  fill(paint, "#1c110c", "M78 176C70 92 108 46 154 46s84 46 74 128c-4 40-14 62-26 76H104c-14-16-22-40-26-74Z");
  fill(paint, blend(paint, [90, 90], [220, 260], ["#f2c9a0", "#d99b6c", "#9a5b3a"]), "M100 152c0-50 20-76 52-76s52 26 52 76c0 54-20 92-52 92s-52-38-52-92Z");
  fill(paint, "#c68659", "M128 226h50v54c-14 14-36 14-50 0Z");
  fill(paint, blend(paint, [90, 90], [220, 260], ["#f4cfa8", "#dda172", "#a9653f"]), "M104 150c0-48 18-72 48-72s48 24 48 72c0 50-18 86-48 86s-48-36-48-86Z");
  fill(paint, "#1c110c", "M98 142c4-52 24-76 56-76s52 24 54 74c-14-10-22-28-28-44-22 16-54 22-82 46Z");
  for (let ring = 0; ring < 3; ring++) {
    paint.fillStyle = ["#d8d2c0", "#f3eedd", "#fffaf0"][ring];
    for (let fold = 0; fold < 15; fold++) {
      const angle = Math.PI * (0.06 + (fold / 14) * 0.88);
      paint.beginPath();
      paint.ellipse(153 + Math.cos(angle) * (78 - ring * 13), 246 + Math.sin(angle) * (48 - ring * 9), 15 - ring * 2, 11 - ring * 1.5, angle, 0, Math.PI * 2);
      paint.fill();
    }
  }
  fill(paint, "#b4714a", "M150 158c-4 18-12 26-10 32 4 5 14 5 20 1-4-2-9-3-10-6Z");
  fill(paint, "#9c3b32", "M132 207c8-5 14-5 20-2 6-3 12-3 20 2-6 10-32 11-40 0Z");
  fill(paint, "#6e2622", "M132 207c12 2 28 2 40 0-12 4-28 4-40 0Z");
  for (const x of [126, 178]) fill(paint, "#3a2116", `M${x - 15} 134c8-7 20-8 30-3-10-1-20 0-30 3Z`);
  ball(paint, 153, 292, 9, ["#ffe7ae", "#c9952f", "#5b3c0c"]);
}
/** Três luas e um farol apagado. */
function moons(paint: Paint) {
  fill(paint, blend(paint, [0, 0], [0, 210], ["#0c1a44", "#24407c", "#6f6ea8", "#e59a78"]), "M0 0h480v300H0z");
  ball(paint, 96, 74, 30, ["#fffbe6", "#f5dd9a", "#d8a860"]);
  ball(paint, 196, 44, 15, ["#ffffff", "#cfe4f5", "#8fb0d6"]);
  ball(paint, 262, 96, 9, ["#ffe1d0", "#ef9a7a", "#b95a4a"]);
  fill(paint, "#3c3a72", "M0 206C60 166 120 184 176 170s96-34 156-8 92 12 148 22v40H0z");
  fill(paint, blend(paint, [0, 200], [0, 300], ["#54568f", "#2b3b73", "#101d47"]), "M0 204h480v96H0z");
  paint.fillStyle = "#f5dd9a";
  for (let line = 0; line < 9; line++) paint.fillRect(96 - 26 + line * 1.4 + Math.sin(line * 2) * 7, 214 + line * 9, 46 - line * 2.4, 2.6);
  fill(paint, "#0e1534", "M330 300c8-34 34-46 62-50s62 16 88 50Z");
  fill(paint, "#e8dcc6", "M380 258l6-96h20l6 96Z");
  fill(paint, "#b0402f", "M382.500 218h27l1.500 20h-30ZM385 180h22l1.300 18h-24.600Z");
  fill(paint, "#1a2246", "M382 146h28v16h-28ZM379 146l17-16 17 16Z");
}
/** Pão, jarro e um prato vazio: as uvas entram depois, uma a uma. */
function still(paint: Paint) {
  fill(paint, blend(paint, [0, 0], [270, 190], ["#58683f", "#33402a", "#171d14"]), "M0 0h270v270H0z");
  fill(paint, blend(paint, [0, 180], [0, 270], ["#8a4f2c", "#4a2614"]), "M0 184h270v86H0z");
  fill(paint, blend(paint, [30, 40], [110, 200], ["#dfe7e6", "#7f9ba6", "#33505f"]), "M44 196c-14-30-12-66 8-84V74c-4-8-4-14 2-18h38c6 4 6 10 2 18v38c20 18 22 54 8 84Z");
  fill(paint, "#223845", "M52 62h44v7H52Z");
  paint.strokeStyle = "#5f7f8c";
  paint.lineWidth = 8;
  paint.stroke(new Path2D("M100 92c30-4 30 52 6 62"));
  fill(paint, blend(paint, [150, 190], [150, 226], ["#f4ead2", "#b79e74"]), "M122 210c0-12 30-18 64-18s64 6 64 18-30 19-64 19-64-7-64-19Z");
  fill(paint, blend(paint, [20, 196], [110, 240], ["#e7b36a", "#b06d2c", "#6a3a16"]), "M14 226c0-20 22-30 48-30s48 10 48 30-20 24-48 24-48-4-48-24Z");
  paint.strokeStyle = "#f6d79c";
  paint.lineWidth = 3;
  for (const x of [38, 58, 78]) paint.stroke(new Path2D(`M${x} 206c8 4 10 12 8 22`));
}
/** Um mar bravo, com uma baleia que a tinta esconde. */
function sea(paint: Paint) {
  fill(paint, blend(paint, [0, 0], [0, 170], ["#39424d", "#77838a", "#c9c4ac"]), "M0 0h560v380H0z");
  fill(paint, "#2a333d", "M0 0h560v46C480 84 440 40 360 66S210 92 130 62 40 84 0 70Z");
  const bands: [string, string][] = [["#4d6b70", "M0 158C80 132 150 176 230 156s170-34 330 6v218H0Z"], ["#2f5560", "M0 200c70-40 120 20 200 0s130-56 220-10 100 10 140-6v196H0Z"], ["#17404e", "M0 250c60-26 110 30 180 4s130-50 210-8 120 20 170-4v138H0Z"], ["#0c2a38", "M0 318c90-30 150 24 250-2s200-34 310 6v58H0Z"]];
  for (const [colour, path] of bands) fill(paint, colour, path);
  paint.strokeStyle = "#e9ede0";
  paint.lineCap = "round";
  for (const [wide, path] of [[7, "M150 196c26-18 52-10 66 4"], [6, "M330 176c34-16 62-8 84 10"], [8, "M60 246c22-14 48-8 62 8"], [9, "M380 242c30-12 60-4 80 12"], [6, "M230 320c24-10 50-8 66 2"]] as const) {
    paint.lineWidth = wide;
    paint.stroke(new Path2D(path));
  }
  fill(paint, "#3a2016", "M252 138c16 20 62 22 88 2l-8 24c-20 10-50 10-70 0Z");
  fill(paint, "#e7dcc2", "M292 62c26 18 34 46 30 74h-30ZM284 78c-16 18-24 38-26 58h26Z");
}
/** Formas que não são nada. De noite, são outra coisa. */
function sparks(paint: Paint) {
  fill(paint, "#d9cdb4", "M0 0h340v400H0z");
  fill(paint, "#1f3a5f", "M34 46h150v196H34z");
  fill(paint, "#c8502f", "M128 126l164 46-72 176-148-60Z");
  fill(paint, "#e3a92f", "M236 40a66 66 0 1 1-.1 132 66 66 0 0 1 0-132Z");
  fill(paint, "#161616", "M58 300h120v22H58ZM250 210h22v140h-22Z");
  fill(paint, "#6f8f7a", "M40 340a46 46 0 0 1 92 0Z");
}

const FRAMES: Record<WorkId, { wood: string; light: string; wide: number; gloss: number }> = {
  sitter: { wood: "#a9782a", light: "#f2cf7c", wide: 42, gloss: 220 },
  moons: { wood: "#8b6a33", light: "#e8c987", wide: 32, gloss: 200 },
  grapes: { wood: "#5a3018", light: "#a56a3c", wide: 34, gloss: 120 },
  sea: { wood: "#b38736", light: "#ffe09a", wide: 46, gloss: 230 },
  empty: { wood: "#9d7430", light: "#efc978", wide: 38, gloss: 215 },
  sparks: { wood: "#1d1a18", light: "#5b534c", wide: 16, gloss: 90 },
};

/** Moldura com canto em meia esquadria e um friso de contas. */
function frame(paint: Paint, relief: Paint, id: WorkId) {
  const { x, y, width, height } = WORKS[id];
  const { wood, light, wide, gloss } = FRAMES[id];
  const [left, top] = [x - width / 2, y - height / 2];
  const ring = (sheet: Paint, out: number, style: string) => {
    sheet.strokeStyle = style;
    sheet.strokeRect(left - out, top - out, width + out * 2, height + out * 2);
  };
  for (let step = 0; step < wide; step++) {
    const part = step / (wide - 1);
    // O perfil da madeira: um degrau, uma curva e a borda de fora.
    const high = 0.42 + 0.58 * Math.sin(Math.min(1, part * 1.15) * Math.PI) ** 0.7 - (Math.abs(part - 0.22) < 0.05 ? 0.25 : 0);
    paint.lineWidth = relief.lineWidth = 1.6;
    ring(paint, step + 0.5, `color-mix(in oklab, ${wood}, ${light} ${Math.round(high * 62)}%)`);
    ring(relief, step + 0.5, `rgb(${90 + high * 160} ${gloss} 0)`);
  }
  if (wide < 30) return;
  const [out, count] = [wide * 0.72, (size: number) => Math.round(size / 13)];
  const bead = (bx: number, by: number) => {
    ball(paint, bx, by, 4.4, [light, wood]);
    ball(relief, bx, by, 4.4, [`rgb(255 ${gloss} 0)`, `rgb(150 ${gloss} 0)`], 0);
  };
  for (const [size, place] of [[width, (part: number, side: number) => [left - out + part * (width + out * 2), side ? top - out : top + height + out]], [height, (part: number, side: number) => [side ? left - out : left + width + out, top - out + part * (height + out * 2)]]] as const) {
    const many = count(size + out * 2);
    for (let at = 0; at <= many; at++) for (const side of [0, 1]) bead(...(place(at / many, side) as [number, number]));
  }
}

function plate(paint: Paint, relief: Paint, x: number, y: number, title: string, font: string) {
  paint.font = `19px ${font}`;
  const width = Math.max(110, paint.measureText(title).width + 34);
  paint.fillStyle = blend(paint, [x - width / 2, y], [x + width / 2, y + 34], ["#8d6a2c", "#dcb768", "#8d6a2c"]);
  paint.beginPath();
  paint.roundRect(x - width / 2, y, width, 34, 4);
  paint.fill();
  relief.fillStyle = "rgb(70 200 0)";
  relief.beginPath();
  relief.roundRect(x - width / 2, y, width, 34, 4);
  relief.fill();
  paint.fillStyle = "#1c1206";
  paint.textAlign = "center";
  paint.textBaseline = "middle";
  paint.fillText(title, x, y + 18);
}

/** As uvas que ainda restam no prato. */
export function layGrapes(paint: Paint, count: number) {
  const { x, y } = WORKS.grapes;
  for (let at = 0; at < count; at++) {
    const row = at < 4 ? 0 : at < 7 ? 1 : 2;
    const place = row === 0 ? at - 1.5 : row === 1 ? at - 5 : at - 7.5;
    ball(paint, x + 52 + place * 21, y + 62 - row * 17, 12.5, ["#f3c8ee", "#7c3a86", "#2c1038"], 0.45);
  }
}

/** Pinta a parede inteira. Cada quadro espera a sua vez, para a página não travar. */
export async function paintWall(titles: Titles, wall: [string, string], font: string, alive: () => boolean) {
  const sheet = canvasOf(WALL.width * GRAIN, WALL.height * GRAIN);
  const relief = canvasOf(WALL.width * GRAIN, WALL.height * GRAIN);
  for (const paint of [sheet, relief]) paint.scale(GRAIN, GRAIN);
  const random = luck(77);

  sheet.fillStyle = blend(sheet, [0, 0], [0, WALL.floor], [wall[0], wall[1]]);
  sheet.fillRect(0, 0, WALL.width, WALL.floor);
  relief.fillStyle = "rgb(20 18 0)";
  relief.fillRect(0, 0, WALL.width, WALL.height);
  // Papel de parede com um ramo que se repete.
  for (let column = 0; column * 75 < WALL.width; column++)
    for (let row = 0; row * 92 < WALL.floor; row++) {
      const [x, y] = [column * 75 + 37, row * 92 + (column % 2 ? 46 : 0)];
      const leaf = new Path2D();
      for (const side of [1, -1]) {
        leaf.moveTo(x, y + 30);
        leaf.bezierCurveTo(x + side * 28, y + 18, x + side * 26, y - 14, x, y - 28);
        leaf.bezierCurveTo(x + side * 10, y - 8, x + side * 8, y + 12, x, y + 30);
      }
      sheet.fillStyle = "rgb(255 220 170 / 0.06)";
      sheet.fill(leaf);
      relief.fillStyle = "rgb(30 62 0)";
      relief.fill(leaf);
    }
  // Rodapé, trilho dos quadros e o chão de tábuas.
  for (const [y, tall, tone, high] of [[56, 12, "#3a2a1c", 90], [772, 10, "#3a2a1c", 80], [782, 68, "#2a1d14", 50]] as const) {
    sheet.fillStyle = tone;
    sheet.fillRect(0, y, WALL.width, tall);
    relief.fillStyle = `rgb(${high} 90 0)`;
    relief.fillRect(0, y, WALL.width, tall);
  }
  sheet.fillStyle = "#4a2d1a";
  sheet.fillRect(0, WALL.floor, WALL.width, WALL.height - WALL.floor);
  for (let board = 0; board < 5; board++) {
    const y = WALL.floor + board ** 1.35 * 18;
    for (let x = -random() * 200; x < WALL.width; x += 190 + random() * 160) {
      sheet.fillStyle = `rgb(${random() < 0.5 ? "0 0 0" : "255 190 120"} / ${0.04 + random() * 0.08})`;
      sheet.fillRect(x, y, 200 + random() * 100, 60);
    }
    sheet.fillStyle = "rgb(0 0 0 / 0.5)";
    sheet.fillRect(0, y, WALL.width, 1.6);
  }
  relief.fillStyle = "rgb(24 150 0)";
  relief.fillRect(0, WALL.floor, WALL.width, WALL.height - WALL.floor);
  // Um banco para quem cansa.
  for (const [paint, seat, leg] of [[sheet, "#6b2226", "#1c130d"], [relief, "rgb(120 60 0)", "rgb(110 120 0)"]] as const) {
    paint.fillStyle = leg;
    for (const x of [890, 1094]) paint.fillRect(x, 772, 16, 100);
    paint.fillStyle = seat;
    paint.beginPath();
    paint.roundRect(868, 742, 264, 36, 14);
    paint.fill();
  }

  const jobs: [WorkId, (paint: Paint) => void, (x: number, y: number) => number][] = [
    ["sitter", sitter, (x, y) => Math.atan2(y - 0.42, x - 0.5) + Math.PI / 2],
    ["moons", moons, (x, y) => (y > 0.68 ? 0 : Math.sin(x * 7 + y * 4) * 0.5)],
    ["grapes", still, (x, y) => x * 2 + y * 3],
    ["sea", sea, (x, y) => Math.sin(x * 11 + y * 6) * 0.75],
    ["sparks", sparks, (x) => (x < 0.5 ? 1.2 : -0.9)],
  ];
  for (const [at, [id, draw, flow]] of jobs.entries()) {
    const { x, y, width, height } = WORKS[id];
    const sketch = canvasOf(width, height);
    draw(sketch);
    oil(sketch, sheet, relief, x - width / 2, y - height / 2, 11 + at * 97, flow, id === "sitter" ? 0.72 : 1);
    await new Promise((done) => setTimeout(done));
    if (!alive()) return null;
  }
  // A tela vazia mostra a parede de trás, mais clara onde um quadro já esteve, e o prego.
  const { empty, sea: waves } = WORKS;
  sheet.fillStyle = "rgb(255 220 180 / 0.13)";
  sheet.fillRect(empty.x - empty.width / 2, empty.y - empty.height / 2, empty.width, empty.height);
  ball(sheet, empty.x, empty.y - 120, 6, ["#e8e2d2", "#4a443a"]);
  ball(relief, empty.x, empty.y - 120, 6, ["rgb(255 255 0)", "rgb(120 200 0)"], 0);
  // A baleia, no canal azul do relevo: só a luz de raspão a mostra.
  relief.save();
  relief.globalCompositeOperation = "lighter";
  relief.translate(waves.x - waves.width / 2, waves.y - waves.height / 2);
  const whale = canvasOf(waves.width, waves.height);
  const body = new Path2D("M96 286c8-66 100-88 190-78 62 7 98 28 132 20 16-4 24-28 56-30-6 20-16 27-26 33 14 2 24 10 30 24-28 3-40-9-56-11-36 34-92 62-176 62-70 0-144 2-150-20Z");
  fill(whale, blend(whale, [0, 206], [0, 306], ["#0000d8", "#0000a0", "#000050"]), body);
  whale.clip(body);
  whale.strokeStyle = "#00002c";
  whale.lineWidth = 3;
  for (let fold = 0; fold < 6; fold++) whale.stroke(new Path2D(`M${100 + fold * 6} ${288 + fold * 3}c50 ${-14 + fold * 3} 110 ${-10 + fold * 2} 158 ${-22 + fold * 5}`));
  fill(whale, "#000020", "M152 258a6 6 0 1 1 12 0 6 6 0 0 1-12 0Z");
  fill(whale, "#000068", "M232 278c26 4 46 24 50 44-30-2-54-16-62-40Z");
  relief.drawImage(whale.canvas, 0, 0, waves.width, waves.height);
  relief.restore();
  sheet.save();
  for (const id of Object.keys(WORKS) as WorkId[]) {
    frame(sheet, relief, id);
    const { x, y, height } = WORKS[id];
    plate(sheet, relief, x, y + height / 2 + FRAMES[id].wide + 18, titles[id], font);
  }
  sheet.restore();
  return { sheet: sheet.canvas, relief: relief.canvas, /** O prato antes das uvas, para tirar uma sem repintar tudo. */ dish: dishOf(sheet) };
}

/** O pedaço da parede onde ficam as uvas. */
export const DISH = { x: WORKS.grapes.x - 10, y: WORKS.grapes.y + 4, width: 126, height: 84 };
function dishOf(sheet: Paint) {
  const copy = canvasOf(DISH.width * GRAIN, DISH.height * GRAIN);
  copy.drawImage(sheet.canvas, -Math.round(DISH.x * GRAIN), -Math.round(DISH.y * GRAIN));
  return copy.canvas;
}
/** O prato com as uvas que restam, pronto para colar na parede. */
export function dishWith(dish: HTMLCanvasElement, count: number) {
  const copy = canvasOf(dish.width, dish.height);
  copy.drawImage(dish, 0, 0);
  copy.scale(GRAIN, GRAIN);
  copy.translate(-DISH.x, -DISH.y);
  layGrapes(copy, count);
  return copy.canvas;
}

export const BIRD = { size: 190, grain: 1.6 };
/** O pássaro em tons de altura: o claro é o que está mais perto de quem olha. */
export function drawBird(paint: Paint, pose: Pose, way: 1 | -1) {
  const size = BIRD.size * BIRD.grain;
  paint.setTransform(1, 0, 0, 1, 0, 0);
  paint.clearRect(0, 0, size, size);
  // Os pés ficam no meio, embaixo.
  paint.setTransform(way * BIRD.grain, 0, 0, BIRD.grain, size / 2, size * 0.94);
  paint.lineCap = "round";
  const tone = (high: number) => `rgb(${high} ${high} ${high})`;
  const legs = pose === "fly" ? 7 : 20;
  paint.strokeStyle = tone(120);
  paint.lineWidth = 3.6;
  for (const x of [-6, 7]) paint.stroke(new Path2D(`M${x} ${-legs - 4}l${pose === "fly" ? -6 : 1} ${legs}m-8 3l8-3 9 3`));
  paint.save();
  paint.translate(0, -legs);
  if (pose === "peck") paint.rotate(0.5);
  // Rabo, corpo e peito.
  fill(paint, tone(105), "M-30-34C-52-30-72-20-84-8c20 2 40-2 58-12Z");
  const body = paint.createRadialGradient(8, -46, 4, 0, -34, 50);
  body.addColorStop(0, tone(238));
  body.addColorStop(0.55, tone(188));
  body.addColorStop(1, tone(88));
  paint.fillStyle = body;
  paint.beginPath();
  paint.ellipse(-2, -34, 42, 33, 0.16, 0, Math.PI * 2);
  paint.fill();
  // Cabeça: de lado, para trás ou de frente.
  const [hx, hy] = pose === "back" ? [14, -74] : [28, -72];
  const head = paint.createRadialGradient(hx + 3, hy - 6, 2, hx, hy, 24);
  head.addColorStop(0, tone(245));
  head.addColorStop(1, tone(110));
  paint.fillStyle = head;
  paint.beginPath();
  paint.arc(hx, hy, 22, 0, Math.PI * 2);
  paint.fill();
  const beak = pose === "back" ? -1 : 1;
  if (pose === "look") fill(paint, tone(200), `M${hx - 6} ${hy + 1}l6 13 6-13q-6-5-12 0Z`);
  else fill(paint, tone(190), `M${hx + beak * 19} ${hy - 7}l${beak * 19} 8-${beak < 0 ? -20 : 20} 7Z`);
  if (pose === "fly") {
    for (const [tilt, high] of [[-0.25, 150], [0.28, 215]]) {
      paint.save();
      paint.translate(-4, -48);
      paint.rotate(tilt);
      fill(paint, tone(high), "M-14 4C-44-22-58-56-50-88c12 8 16 12 20 20 0-12 2-20 8-30 8 12 10 20 12 30 4-10 8-16 16-22 6 36 4 66-6 92Z");
      paint.restore();
    }
  } else {
    fill(paint, tone(150), "M14-46C-8-62-36-52-58-20c24 8 54 2 72-26Z");
    paint.strokeStyle = tone(95);
    paint.lineWidth = 2;
    for (const path of ["M6-44C-10-40-26-30-42-20", "M10-38C0-30-16-22-28-17"]) paint.stroke(new Path2D(path));
  }
  paint.fillStyle = tone(8);
  for (const x of pose === "look" ? [-8, 8] : [beak * 8]) {
    paint.beginPath();
    paint.arc(hx + x, hy - 5, 3.6, 0, Math.PI * 2);
    paint.fill();
  }
  paint.restore();
}
/** Onde ficam os olhos, em relação aos pés: no escuro, é só o que se vê dele. */
export function eyesOf(pose: Pose, way: 1 | -1): { x: number; y: number }[] {
  const y = pose === "fly" ? -84 : -97;
  if (pose === "peck") return [{ x: 70 * way, y: -66 }];
  if (pose === "look") return [{ x: 20 * way, y }, { x: 36 * way, y }];
  return [{ x: (pose === "back" ? 6 : 36) * way, y }];
}
export { FINDS, GRAPES, HOME };
