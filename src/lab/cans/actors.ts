/** Quem aparece na cena: as latas e os papagaios. Tudo é desenhado aqui, sem imagem de fora. */
type Ink = CanvasRenderingContext2D;
export type Feathers = { body: string; shade: string; light: string; brow: string; cheek: string; flash: string; tip: string; beak: string };
/** O papagaio do eco, e a arara que faz o papel da outra pessoa. */
export const ECHO: Feathers = { body: "#3fa34d", shade: "#1f6b3c", light: "#8fd160", brow: "#3fb2d8", cheek: "#ffd23f", flash: "#e8413a", tip: "#2456a8", beak: "#3a3540" };
export const MACAW: Feathers = { body: "#e23b2e", shade: "#9c1f2b", light: "#ff7a4d", brow: "#e23b2e", cheek: "#fff3df", flash: "#ffc62e", tip: "#1f64c8", beak: "#f3e3c8" };

export type Label = { paper: string; band: string; ink: string; name: string; fruit: "tomato" | "corn" };
const PI = Math.PI;

/** O rótulo aberto, que depois se enrola na lata. Mostra meia volta. */
export function printLabel({ paper, band, ink, name, fruit }: Label, font: string) {
  const sheet = document.createElement("canvas");
  const [w, h] = [(sheet.width = 420), (sheet.height = 260)];
  const c = sheet.getContext("2d")!;
  c.fillStyle = paper;
  c.fillRect(0, 0, w, h);
  c.fillStyle = band;
  c.fillRect(0, 0, w, 20);
  c.fillRect(0, h - 20, w, 20);
  c.fillRect(0, 28, w, 4);
  c.fillRect(0, h - 32, w, 4);
  c.save();
  c.translate(w / 2, 104);
  for (let ray = 0; ray < 24; ray++) {
    c.rotate(PI / 12);
    c.beginPath();
    c.moveTo(-7, -40);
    c.lineTo(0, -66);
    c.lineTo(7, -40);
    c.fill();
  }
  c.restore();
  c.save();
  c.translate(w / 2, 104);
  if (fruit === "tomato") {
    c.fillStyle = "#e5392b";
    c.beginPath();
    c.ellipse(0, 4, 42, 37, 0, 0, 2 * PI);
    c.fill();
    c.fillStyle = "#ff8a66";
    c.beginPath();
    c.ellipse(-15, -8, 11, 7, -0.6, 0, 2 * PI);
    c.fill();
    c.fillStyle = "#2f7d3b";
    for (let leaf = 0; leaf < 5; leaf++) {
      c.save();
      c.translate(0, -28);
      c.rotate(-1.4 + leaf * 0.7);
      c.beginPath();
      c.moveTo(-5, 0);
      c.quadraticCurveTo(0, -26, 5, 0);
      c.fill();
      c.restore();
    }
  } else {
    c.rotate(0.35);
    c.fillStyle = "#ffcf3a";
    c.beginPath();
    c.ellipse(0, -4, 21, 46, 0, 0, 2 * PI);
    c.fill();
    c.fillStyle = "#e79a1b";
    for (let row = -4; row < 4; row++) for (let col = -1; col < 2; col++) c.fillRect(col * 11 - 1 + (row & 1 ? 4 : 0), row * 10 - 2, 3, 6);
    c.fillStyle = "#2f8d46";
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, 48);
      c.quadraticCurveTo(side * 46, 26, side * 24, -22);
      c.quadraticCurveTo(side * 16, 22, 0, 48);
      c.fill();
    }
  }
  c.restore();
  c.fillStyle = ink;
  c.textAlign = "center";
  c.font = `700 52px ${font}`;
  c.fillText(name, w / 2, 212, w * 0.66);
  return sheet;
}

/** Quanto a boca da lata aparece aberta para quem olha. */
const TILT = 0.4;
export type Can = { x: number; y: number; turn: number; radius: number; long: number; /** A base virada para cá, e não a boca. */ shut?: boolean; /** Brilho de dentro, de 0 a 1. */ glow?: number; hue: string; night: number };

/** A lata deitada. O eixo vai da face que a gente vê até a outra ponta. */
export function drawCan(c: Ink, label: HTMLCanvasElement, { x, y, turn, radius: r, long, shut, glow = 0, hue, night }: Can) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  const end = r * 0.93;
  const body = () => {
    c.beginPath();
    c.moveTo(0, -r);
    c.lineTo(long, -end);
    c.ellipse(long, 0, end * TILT, end, 0, -PI / 2, PI / 2);
    c.lineTo(0, r);
    c.ellipse(0, 0, r * TILT, r, 0, PI / 2, -PI / 2, true);
  };
  const tin = c.createLinearGradient(0, -r, 0, r);
  for (const [at, tone] of [[0, "#7d8894"], [0.14, "#eef3f4"], [0.3, "#b9c3c9"], [0.52, "#8e9aa5"], [0.72, "#69747f"], [0.88, "#a9a79f"], [1, "#565d68"]] as const) tin.addColorStop(at, tone);
  body();
  c.fillStyle = tin;
  c.fill();
  c.save();
  body();
  c.clip();
  // Os frisos da lata, dos dois lados do rótulo.
  for (const at of [0.045, 0.09, 0.9, 0.945]) {
    for (const [shift, tone] of [[0, "rgba(40,48,60,.5)"], [r * 0.03, "rgba(255,255,255,.55)"]] as const) {
      c.beginPath();
      c.ellipse(at * long + shift, 0, r * TILT, r, 0, -PI / 2, PI / 2);
      c.strokeStyle = tone;
      c.lineWidth = r * 0.03;
      c.stroke();
    }
  }
  // O rótulo, em tiras que fazem a volta.
  const [from, to] = [long * 0.14, long * 0.86];
  const strips = r > 30 ? 46 : 18;
  for (let at = 0; at < strips; at++) {
    const [one, two] = [(at / strips - 0.5) * PI, ((at + 1) / strips - 0.5) * PI];
    const top = Math.sin(one) * r;
    const bulge = Math.cos((one + two) / 2) * r * TILT;
    c.save();
    c.transform(0, 1, -1, 0, to + bulge, top);
    c.drawImage(label, (at / strips) * label.width, 0, label.width / strips, label.height, 0, 0, (Math.sin(two) - Math.sin(one)) * r + 0.6, to - from);
    c.restore();
  }
  const shade = c.createLinearGradient(0, -r, 0, r);
  for (const [at, tone] of [[0, "rgba(20,16,40,.42)"], [0.12, "rgba(20,16,40,0)"], [0.2, "rgba(255,255,255,.34)"], [0.34, "rgba(255,255,255,0)"], [0.55, "rgba(20,16,40,.06)"], [1, "rgba(20,16,40,.58)"]] as const) shade.addColorStop(at, tone);
  c.fillStyle = shade;
  c.fillRect(-r, -r, long + r * 2, r * 2);
  if (night) {
    c.fillStyle = `rgba(8,18,44,${night})`;
    c.fillRect(-r, -r, long + r * 2, r * 2);
  }
  c.restore();
  // A face: a boca aberta, com o fundo lá dentro, ou a base com o furo do fio.
  c.beginPath();
  c.ellipse(0, 0, r * TILT, r, 0, 0, 2 * PI);
  if (shut) {
    const lid = c.createLinearGradient(-r * TILT, -r, r * TILT, r);
    lid.addColorStop(0, "#f2f5f4");
    lid.addColorStop(0.5, "#a7b1b8");
    lid.addColorStop(1, "#6f7984");
    c.fillStyle = lid;
    c.fill();
    for (const part of [0.78, 0.5]) {
      c.beginPath();
      c.ellipse(0, 0, r * TILT * part, r * part, 0, 0, 2 * PI);
      c.strokeStyle = "rgba(50,58,70,.45)";
      c.lineWidth = Math.max(0.7, r * 0.035);
      c.stroke();
    }
  } else {
    const deep = c.createLinearGradient(-r * 0.4, -r, r * 0.3, r);
    deep.addColorStop(0, "#2a2630");
    deep.addColorStop(0.55, "#4d4a55");
    deep.addColorStop(1, "#8b8d93");
    c.fillStyle = deep;
    c.fill();
    c.save();
    c.clip();
    for (let ring = 1; ring < 5; ring++) {
      c.beginPath();
      c.ellipse(ring * r * 0.1, 0, r * TILT * (1 - ring * 0.1), r * (1 - ring * 0.08), 0, 0, 2 * PI);
      c.strokeStyle = `rgba(255,255,255,${0.16 - ring * 0.025})`;
      c.lineWidth = r * 0.025;
      c.stroke();
    }
    if (glow > 0.01) {
      const fire = c.createRadialGradient(r * 0.16, 0, 0, r * 0.1, 0, r);
      fire.addColorStop(0, hue);
      fire.addColorStop(1, "transparent");
      c.globalAlpha = Math.min(1, glow);
      c.fillStyle = fire;
      c.fillRect(-r, -r, r * 2, r * 2);
      c.globalAlpha = 1;
    }
    c.restore();
  }
  for (const [grow, tone, wide] of [[1, "#5b636e", 0.085], [0.985, "#f4f7f6", 0.045]] as const) {
    c.beginPath();
    c.ellipse(0, 0, r * TILT * grow, r * grow, 0, 0, 2 * PI);
    c.strokeStyle = tone;
    c.lineWidth = Math.max(0.8, r * wide);
    c.stroke();
  }
  c.restore();
}

export type Pose = { /** O quanto o bico abre. */ beak: number; /** Atenção: inclina e arrepia. */ ear: number; /** 1 é olho fechado. */ blink: number; /** O corpo sobe e desce. */ bob: number; /** Batida das asas abertas, em voltas, ou vazio para elas fechadas. */ flap: number | null };

/** O papagaio, olhando para a esquerda. Os pés ficam em 0,0 e a altura é 1. */
export function drawParrot(c: Ink, x: number, y: number, size: number, f: Feathers, { beak, ear, blink, bob, flap }: Pose, flip = false) {
  c.save();
  c.translate(x, y);
  c.scale(flip ? -size : size, size);
  const fill = (tone: string, draw: () => void) => {
    c.beginPath();
    draw();
    c.fillStyle = tone;
    c.fill();
  };
  // A cauda comprida, em três penas.
  for (const [lean, tone, long] of [[0.1, f.shade, 0.5], [0.04, f.tip, 0.56], [-0.02, f.flash, 0.46]] as const)
    fill(tone, () => {
      c.moveTo(0.06, -0.12);
      c.quadraticCurveTo(0.2 + lean, 0.1, 0.22 + lean, long);
      c.quadraticCurveTo(0.1 + lean, 0.16, -0.02, -0.06);
    });
  c.translate(0, -bob * 0.02);
  c.rotate(-ear * 0.05);
  const wing = (up: number, behind: boolean) => {
    c.save();
    c.translate(0.04, -0.52);
    c.rotate(up);
    for (const [tone, long, wide] of [[f.tip, 0.74, 0.15], [f.flash, 0.55, 0.16], [behind ? f.shade : f.body, 0.38, 0.17]] as const)
      fill(tone, () => {
        c.moveTo(-0.06, 0);
        c.quadraticCurveTo(long * 0.5, -wide * 1.5, long, -0.02);
        c.quadraticCurveTo(long * 0.8, wide, long * 0.5, wide * 0.9);
        c.quadraticCurveTo(long * 0.2, wide * 1.2, -0.04, 0.12);
      });
    c.restore();
  };
  if (flap !== null) wing(-0.5 + Math.sin(flap * 2 * PI) * 0.85, true);
  // O corpo, com o peito claro e as penas marcadas.
  const trunk = () => {
    c.moveTo(-0.17, -0.7);
    c.bezierCurveTo(-0.27, -0.5, -0.27, -0.2, -0.08, -0.03);
    c.bezierCurveTo(0.02, 0.04, 0.14, 0, 0.17, -0.12);
    c.bezierCurveTo(0.24, -0.34, 0.2, -0.58, 0.12, -0.74);
  };
  fill(f.body, trunk);
  c.save();
  c.beginPath();
  trunk();
  c.clip();
  fill(f.light, () => c.ellipse(-0.24, -0.36, 0.15, 0.32, -0.08, 0, 2 * PI));
  c.strokeStyle = f.shade;
  c.globalAlpha = 0.35;
  c.lineWidth = 0.008;
  for (let row = 0; row < 6; row++)
    for (let col = 0; col < 5; col++) {
      c.beginPath();
      c.arc(-0.2 + col * 0.075 + (row & 1) * 0.037, -0.58 + row * 0.088, 0.032, 0.2, PI - 0.2);
      c.stroke();
    }
  c.globalAlpha = 1;
  c.restore();
  if (flap === null) {
    // A asa fechada, em camadas.
    for (const [tone, grow, drop] of [[f.tip, 1, 0.07], [f.flash, 0.8, 0.02], [f.shade, 0.72, 0], [f.body, 0.62, -0.02]] as const)
      fill(tone, () => {
        c.moveTo(-0.03, -0.58 + drop * 0.3);
        c.bezierCurveTo(0.16 * grow, -0.66 + drop, 0.3 * grow, -0.4 + drop, 0.27 * grow + 0.02, -0.62 + 0.66 * grow + drop * 0.6);
        c.bezierCurveTo(0.12 * grow, -0.62 + 0.52 * grow + drop, -0.07, -0.4 + drop, -0.03, -0.58 + drop * 0.3);
      });
    c.strokeStyle = f.shade;
    c.lineWidth = 0.009;
    for (let feather = 0; feather < 3; feather++) {
      c.beginPath();
      c.moveTo(0.04 + feather * 0.035, -0.4 + feather * 0.03);
      c.quadraticCurveTo(0.11 + feather * 0.03, -0.3, 0.12 + feather * 0.03, -0.19 + feather * 0.02);
      c.stroke();
    }
  } else wing(-0.2 + Math.sin(flap * 2 * PI) * 0.95, false);
  // A cabeça vira um pouco para escutar.
  c.save();
  c.translate(-0.01, -0.68);
  c.rotate(-ear * 0.16 + beak * 0.06);
  c.translate(0.01, 0.68);
  if (ear > 0.02)
    for (let plume = 0; plume < 4; plume++)
      fill(plume & 1 ? f.light : f.body, () => {
        const [px, py] = [0.02 + plume * 0.045, -0.95 + plume * 0.055];
        c.moveTo(px - 0.05, py + 0.06);
        c.quadraticCurveTo(px + 0.01, py - 0.05 * ear, px + 0.05 + 0.05 * ear, py - 0.07 * ear);
        c.quadraticCurveTo(px + 0.05, py + 0.03, px + 0.04, py + 0.1);
      });
  fill(f.body, () => c.ellipse(-0.03, -0.79, 0.175, 0.17, 0, 0, 2 * PI));
  // O bico de baixo, que mexe, e a língua.
  c.save();
  c.translate(-0.15, -0.7);
  c.rotate(-beak * 0.62);
  fill(f.shade, () => c.ellipse(-0.01, 0, 0.05, 0.03, 0.3, 0, 2 * PI));
  fill(f.beak === ECHO.beak ? "#242029" : "#3a3138", () => {
    c.moveTo(0.02, -0.03);
    c.quadraticCurveTo(-0.09, -0.02, -0.105, 0.035);
    c.quadraticCurveTo(-0.03, 0.07, 0.03, 0.03);
  });
  c.restore();
  if (beak > 0.12) fill("#d9566b", () => c.ellipse(-0.19, -0.685 + beak * 0.02, 0.045, 0.014 + beak * 0.012, 0.25, 0, 2 * PI));
  fill(f.cheek, () => c.ellipse(-0.1, -0.765, 0.085, 0.095, 0.1, 0, 2 * PI));
  fill(f.brow, () => {
    c.moveTo(-0.19, -0.83);
    c.quadraticCurveTo(-0.16, -0.96, -0.02, -0.955);
    c.quadraticCurveTo(-0.08, -0.87, -0.19, -0.83);
  });
  fill(f.beak, () => {
    c.moveTo(-0.16, -0.87);
    c.bezierCurveTo(-0.3, -0.9, -0.36, -0.76, -0.3, -0.62);
    c.bezierCurveTo(-0.27, -0.7, -0.21, -0.7, -0.155, -0.7);
    c.quadraticCurveTo(-0.13, -0.79, -0.16, -0.87);
  });
  c.globalAlpha = 0.3;
  fill("#fff", () => c.ellipse(-0.245, -0.825, 0.05, 0.016, -0.5, 0, 2 * PI));
  c.globalAlpha = 1;
  fill("#fffdf4", () => c.ellipse(-0.075, -0.815, 0.044, 0.046, 0, 0, 2 * PI));
  fill("#1b1420", () => c.ellipse(-0.083, -0.815, 0.026 + ear * 0.006, 0.028 + ear * 0.006, 0, 0, 2 * PI));
  fill("#fff", () => c.arc(-0.092, -0.827, 0.009, 0, 2 * PI));
  if (blink > 0.02) fill(f.shade, () => c.ellipse(-0.075, -0.861 + 0.046 * blink, 0.048, 0.05 * blink, 0, 0, 2 * PI));
  c.restore();
  if (flap === null) {
    c.strokeStyle = "#4a4550";
    c.lineWidth = 0.032;
    c.lineCap = "round";
    for (const foot of [-0.03, 0.08])
      for (const toe of [-0.035, 0, 0.035]) {
        c.beginPath();
        c.moveTo(foot, -0.01);
        c.lineTo(foot + toe, 0.035);
        c.stroke();
      }
  }
  c.restore();
}
