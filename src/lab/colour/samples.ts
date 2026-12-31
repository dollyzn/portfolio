/** Três naturezas-mortas simples, para a página já abrir com cor antes de a pessoa mostrar um objeto. */
type Sample = { ground: [string, string]; table: string; fruit: [light: string, body: string, shade: string]; leaf: string; shape: "round" | "pear" | "cut" };

export const SAMPLES: readonly Sample[] = [
  { ground: ["#0f5257", "#0b3c49"], table: "#e8dcc4", fruit: ["#ffb347", "#f07818", "#b8430a"], leaf: "#4f7d3a", shape: "round" },
  { ground: ["#f3c6c9", "#e79aa8"], table: "#7a1f3d", fruit: ["#d8447a", "#8e1650", "#4d0a30"], leaf: "#2f6b4f", shape: "pear" },
  { ground: ["#c9d8f0", "#8fb0e0"], table: "#27408b", fruit: ["#fff36b", "#f5cf1b", "#c79200"], leaf: "#7aa83a", shape: "cut" },
];

const SIZE = 480;

export function drawSample({ ground, table, fruit, leaf, shape }: Sample) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const paint = canvas.getContext("2d")!;
  const wall = paint.createLinearGradient(0, 0, SIZE, SIZE);
  wall.addColorStop(0, ground[0]);
  wall.addColorStop(1, ground[1]);
  paint.fillStyle = wall;
  paint.fillRect(0, 0, SIZE, SIZE);
  paint.fillStyle = table;
  paint.fillRect(0, 332, SIZE, SIZE);
  paint.fillStyle = "rgb(0 0 0 / 0.26)";
  paint.beginPath();
  paint.ellipse(282, 372, 170, 26, 0, 0, Math.PI * 2);
  paint.fill();

  const body = paint.createRadialGradient(188, 176, 10, 240, 240, 190);
  body.addColorStop(0, fruit[0]);
  body.addColorStop(0.45, fruit[1]);
  body.addColorStop(1, fruit[2]);
  paint.fillStyle = body;
  paint.beginPath();
  if (shape === "pear") {
    paint.moveTo(240, 84);
    paint.bezierCurveTo(300, 84, 292, 170, 344, 226);
    paint.bezierCurveTo(400, 300, 350, 386, 240, 386);
    paint.bezierCurveTo(130, 386, 80, 300, 136, 226);
    paint.bezierCurveTo(188, 170, 180, 84, 240, 84);
  } else paint.arc(240, 240, 146, 0, Math.PI * 2);
  paint.fill();
  if (shape === "cut") {
    // Uma rodela: a polpa e os gomos.
    paint.fillStyle = "#fffbe0";
    paint.beginPath();
    paint.arc(240, 240, 124, 0, Math.PI * 2);
    paint.fill();
    paint.fillStyle = fruit[1];
    for (let slice = 0; slice < 9; slice++) {
      const angle = (slice / 9) * Math.PI * 2;
      paint.beginPath();
      paint.moveTo(240 + Math.cos(angle) * 14, 240 + Math.sin(angle) * 14);
      paint.arc(240, 240, 112, angle - 0.29, angle + 0.29);
      paint.fill();
    }
  } else {
    paint.fillStyle = leaf;
    paint.beginPath();
    paint.moveTo(242, 100);
    paint.quadraticCurveTo(300, 26, 372, 62);
    paint.quadraticCurveTo(330, 122, 242, 100);
    paint.fill();
  }
  return canvas;
}
