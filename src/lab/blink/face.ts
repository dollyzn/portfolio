/** O rosto do susto, pintado uma vez só, em tons de cinza e com grão. Sem ferida nem sangue: o que assusta é a proximidade. */
export function paintFace(canvas: HTMLCanvasElement) {
  const [width, height] = (([canvas.width, canvas.height] = [760, 960]), [760, 960]);
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  /** Uma mancha macia: o mesmo que um pincel de ar. */
  const smudge = (x: number, y: number, rx: number, ry: number, colour: string, strong: number, core = 0, turn = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.scale(rx, ry);
    const soft = g.createRadialGradient(0, 0, core, 0, 0, 1);
    soft.addColorStop(0, `rgb(${colour} / ${strong})`);
    soft.addColorStop(0.55, `rgb(${colour} / ${strong * 0.62})`);
    soft.addColorStop(1, `rgb(${colour} / 0)`);
    g.fillStyle = soft;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const [dark, bone, grey] = ["2 2 3", "196 187 170", "120 114 106"];
  g.fillStyle = "#020203";
  g.fillRect(0, 0, width, height);
  // A cabeça: comprida, um pouco torta, com a luz vindo de baixo.
  smudge(380, 470, 268, 410, grey, 0.75, 0.2, 0.04);
  smudge(372, 560, 214, 330, bone, 0.85, 0.1, 0.04);
  smudge(384, 250, 170, 150, bone, 0.4, 0, 0.04);
  smudge(300, 610, 90, 120, "226 217 200", 0.4);
  smudge(452, 606, 84, 120, "226 217 200", 0.34);
  // O osso do nariz e o lábio de cima pegam luz.
  smudge(378, 540, 26, 120, "236 228 212", 0.55, 0, 0.03);
  smudge(380, 672, 96, 26, "226 217 200", 0.4);
  // Têmporas e bochechas fundas.
  smudge(176, 430, 104, 210, dark, 0.95, 0.1, 0.16);
  smudge(588, 424, 104, 214, dark, 0.95, 0.1, -0.12);
  smudge(228, 690, 84, 150, dark, 0.86, 0, -0.32);
  smudge(534, 690, 84, 150, dark, 0.86, 0, 0.34);
  smudge(346, 624, 17, 13, dark, 0.95);
  smudge(410, 622, 17, 13, dark, 0.95);
  // As órbitas: grandes demais e fundas demais.
  for (const [x, y, turn] of [[278, 430, 0.12], [482, 420, -0.1]]) {
    smudge(x, y, 118, 104, dark, 1, 0.22, turn);
    smudge(x, y + 6, 78, 72, dark, 1, 0.5, turn);
    smudge(x, y - 74, 100, 30, bone, 0.32, 0, turn);
    // O olho não acompanha: está arregalado, olhando para dentro da tela.
    smudge(x, y + 6, 36, 27, "188 182 168", 0.95, 0.5, turn * 1.6);
    smudge(x, y - 13, 46, 17, dark, 0.95, 0.2, turn * 1.6);
    smudge(x, y + 30, 44, 12, dark, 0.8, 0.1, turn);
    smudge(x + (380 - x) * 0.03, y + 5, 11, 12, dark, 1, 0.7);
    smudge(x + 5, y + 1, 3, 3, "232 228 216", 0.9, 0.3);
  }
  // A boca abre mais do que deveria.
  smudge(380, 788, 104, 168, dark, 1, 0.45, 0.03);
  smudge(380, 800, 74, 138, "0 0 0", 1, 0.7, 0.03);
  smudge(380, 938, 110, 30, bone, 0.36);
  // Os dentes de cima, quase sem luz.
  for (let tooth = -3; tooth <= 3; tooth++) smudge(380 + tooth * 15.5, 683 + Math.abs(tooth) ** 1.6 * 4.5, 8.5, 17 - Math.abs(tooth) * 1.6, "150 142 124", 0.62, 0.4);
  smudge(380, 666, 92, 15, dark, 0.7);
  // Rugas que puxam para a boca e para os olhos.
  let seed = 41;
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.lineCap = "round";
  for (let line = 0; line < 64; line++) {
    const side = line % 2 ? 1 : -1;
    const [x, y] = [380 + side * (70 + roll() * 130), 520 + roll() * 330];
    g.strokeStyle = `rgb(${roll() > 0.4 ? dark : bone} / ${(0.03 + roll() * 0.09).toFixed(3)})`;
    g.lineWidth = 1 + roll() * 2.4;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x - side * 14, y + 40, x - side * (30 + roll() * 30), y + 60 + roll() * 60);
    g.stroke();
  }
  // Cabelo molhado, caído na frente.
  for (let hair = 0; hair < 230; hair++) {
    // Quase tudo cai pelos lados; alguns fios soltos atravessam o rosto.
    const stray = hair % 46 === 0;
    const side = roll() > 0.5 ? 1 : -1;
    const out = stray ? 60 + roll() * 60 : 132 + roll() ** 0.7 * 150;
    g.strokeStyle = `rgb(${dark} / ${(stray ? 0.55 : 0.35 + roll() * 0.6).toFixed(2)})`;
    g.lineWidth = stray ? 1.4 : 2 + roll() * 6;
    g.beginPath();
    g.moveTo(380 + side * roll() * 60, 10);
    g.bezierCurveTo(380 + side * (out * 0.9 + 26), 70 + roll() * 60, 380 + side * (out + 22), 330, 380 + side * (stray ? out * 0.4 : out - 6 + roll() * 34), 660 + roll() * 330);
    g.stroke();
  }
  // A borda morre no preto, e o grão junta tudo.
  const edge = g.createRadialGradient(380, 520, 240, 380, 520, 620);
  edge.addColorStop(0, `rgb(${dark} / 0)`);
  edge.addColorStop(0.62, `rgb(${dark} / 0.9)`);
  edge.addColorStop(1, `rgb(${dark} / 1)`);
  g.fillStyle = edge;
  g.fillRect(0, 0, width, height);
  const image = g.getImageData(0, 0, width, height);
  for (let at = 0; at < image.data.length; at += 4) {
    const grain = (roll() - 0.5) * 34 * (0.25 + image.data[at] / 190);
    // Um pouco mais frio do que o resto da história.
    image.data[at] = image.data[at] * 0.93 + grain;
    image.data[at + 1] = image.data[at + 1] * 0.95 + grain;
    image.data[at + 2] = image.data[at + 2] + grain;
  }
  g.putImageData(image, 0, 0);
}
