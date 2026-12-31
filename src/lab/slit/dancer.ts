export type Stage = { wall: string; line: string; floor: string; spot: string; skin: string; dress: string; veil: string; hair: string };

export const SIZE = { width: 640, height: 480 };

/**
 * A bailarina da caixinha, que gira sem parar e segue o cursor. Reta, ela é só um
 * desenho; vista em instantes diferentes, ela vira um parafuso.
 */
export function drawDancer(paint: CanvasRenderingContext2D, { wall, line, floor, spot, skin, dress, veil, hair }: Stage, turn: number, lean: number, width: number, height: number) {
  // Em pé, a cena recua e sobe: embaixo ficam os botões.
  const tall = height > width;
  const scale = tall ? height / 660 : Math.max(width / SIZE.width, height / SIZE.height);
  const middle = tall ? height * 0.4 : height / 2;
  paint.setTransform(scale, 0, 0, scale, width / 2, middle);
  // Tudo que não se mexe continua reto: é a régua para enxergar a dobra.
  const [halfWide, halfTall] = [width / scale / 2, (height - middle) / scale];
  paint.fillStyle = wall;
  paint.fillRect(-halfWide, -halfTall, halfWide * 2, halfTall * 2);
  paint.fillStyle = line;
  for (let x = -Math.ceil(halfWide / 40) * 40; x < halfWide; x += 40) paint.fillRect(x - 1.5, -halfTall, 3, halfTall * 2);
  paint.fillStyle = floor;
  paint.fillRect(-halfWide, 172, halfWide * 2, halfTall);
  paint.fillStyle = spot;
  paint.beginPath();
  paint.arc(0, -8, 196, 0, 7);
  paint.fill();
  paint.fillStyle = hair;
  paint.globalAlpha = 0.18;
  paint.beginPath();
  paint.ellipse(lean, 196, 96, 13, 0, 0, 7);
  paint.fill();
  paint.globalAlpha = 1;

  paint.save();
  paint.translate(lean, 0);
  paint.lineCap = paint.lineJoin = "round";
  /** Um ponto em volta do eixo: para o lado e, com o sinal, para frente ou para trás. */
  const round = (angle: number, radius: number) => ({ x: Math.cos(turn + angle) * radius, z: Math.sin(turn + angle) });
  const limb = (wide: number, colour: string, ...points: [number, number][]) => {
    paint.strokeStyle = colour;
    paint.lineWidth = wide;
    paint.beginPath();
    points.forEach(([x, y]) => paint.lineTo(x, y));
    paint.stroke();
  };
  const arm = (side: number) => {
    const elbow = round(side, 62);
    const hand = round(side + 0.24, 122);
    return { z: elbow.z, draw: () => limb(13, skin, [Math.cos(turn + side) * 20, -78], [elbow.x, -92], [hand.x, -126]) };
  };
  const arms = [arm(0), arm(Math.PI)];
  const leg = round(1.2, 74);
  const knee = { z: leg.z, draw: () => limb(15, skin, [0, 40], [leg.x, 74], [leg.x * 0.16, 122]) };
  const parts = [...arms, knee];
  for (const part of parts) if (part.z < 0) part.draw();

  // A perna que fica, na ponta do pé.
  limb(16, skin, [0, 40], [3, 118], [0, 178]);
  limb(9, dress, [0, 176], [0, 194]);
  // O corpo: a faixa diagonal passa pela frente uma vez por volta.
  paint.fillStyle = dress;
  paint.beginPath();
  paint.moveTo(-25, -84);
  paint.quadraticCurveTo(0, -74, 25, -84);
  paint.quadraticCurveTo(20, -36, 17, -8);
  paint.lineTo(-17, -8);
  paint.quadraticCurveTo(-20, -36, -25, -84);
  paint.fill();
  // A saia, em gomos que giram.
  const petals = 18;
  for (const front of [false, true])
    for (let petal = 0; petal < petals; petal++) {
      const a = round((petal / petals) * Math.PI * 2, 1);
      const b = round(((petal + 1) / petals) * Math.PI * 2, 1);
      if (a.z + b.z >= 0 !== front) continue;
      paint.fillStyle = petal % 2 ? dress : veil;
      paint.beginPath();
      paint.moveTo(a.x * 16, -14 + a.z * 3);
      paint.lineTo(a.x * 104, 30 + a.z * 21);
      paint.lineTo(b.x * 104, 30 + b.z * 21);
      paint.lineTo(b.x * 16, -14 + b.z * 3);
      paint.fill();
    }
  // Pescoço, cabeça e o que há nela.
  limb(13, skin, [0, -84], [0, -108]);
  paint.fillStyle = hair;
  const bun = round(-Math.PI / 2, 19);
  if (bun.z < 0) {
    paint.beginPath();
    paint.arc(bun.x, -152, 12, 0, 7);
    paint.fill();
  }
  paint.fillStyle = skin;
  paint.beginPath();
  paint.ellipse(0, -130, 23, 28, 0, 0, 7);
  paint.fill();
  paint.fillStyle = hair;
  paint.beginPath();
  paint.ellipse(0, -139, 24.5, 21, 0, Math.PI, Math.PI * 2);
  paint.fill();
  for (const eye of [-0.36, 0.36]) {
    const place = round(Math.PI / 2 + eye, 21);
    if (place.z < 0.25) continue;
    paint.beginPath();
    paint.ellipse(place.x, -129, 2.6 * place.z, 4, 0, 0, 7);
    paint.fill();
  }
  const mouth = round(Math.PI / 2, 21);
  if (mouth.z > 0.2) {
    paint.fillStyle = dress;
    paint.beginPath();
    paint.ellipse(mouth.x, -115, 5 * mouth.z, 2.4, 0, 0, 7);
    paint.fill();
  } else if (mouth.z < 0) {
    paint.fillStyle = hair;
    paint.beginPath();
    paint.ellipse(0, -132, 23.5 * -mouth.z, 24, 0, 0, 7);
    paint.fill();
  }
  if (bun.z >= 0) {
    paint.fillStyle = hair;
    paint.beginPath();
    paint.arc(bun.x, -152, 12, 0, 7);
    paint.fill();
  }
  for (const part of parts) if (part.z >= 0) part.draw();
  paint.restore();
  paint.setTransform(1, 0, 0, 1, 0, 0);
}
