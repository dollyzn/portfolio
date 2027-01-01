import type { Flame } from "./candle";

/** A vela de cera, em um quadro só dela, por cima da parede. O pavio fica a 42% da altura. */
export function drawCandle(paint: CanvasRenderingContext2D, wide: number, tall: number, { sway, tall: flame, lit }: { sway: number; tall: number; lit: number }) {
  // Antes de a tela ter tamanho, não há o que desenhar.
  if (wide < 1 || tall < 1) return;
  paint.clearRect(0, 0, wide, tall);
  const x = wide / 2;
  const top = tall * 0.42;
  const size = Math.min(1.15, tall / 250);
  if (lit > 0.02) {
    const halo = paint.createRadialGradient(x, top - 26 * size, 2, x, top - 26 * size, Math.min(wide / 2, top - 26 * size));
    halo.addColorStop(0, `rgb(255 214 140 / ${0.75 * lit})`);
    halo.addColorStop(1, "rgb(255 190 90 / 0)");
    paint.fillStyle = halo;
    paint.fillRect(0, 0, wide, tall);
  }
  paint.save();
  paint.translate(x, top);
  paint.scale(size, size);
  const long = (tall - top) / size;
  const wax = paint.createLinearGradient(0, 0, 0, long);
  wax.addColorStop(0, lit > 0.3 ? "#ffe9bd" : "#8b7a5c");
  wax.addColorStop(0.45, "#c99a56");
  wax.addColorStop(1, "#4a2c17");
  paint.fillStyle = wax;
  paint.beginPath();
  paint.moveTo(-17, long);
  paint.lineTo(-16, 3);
  paint.quadraticCurveTo(0, -5, 16, 2);
  // A cera que escorreu.
  paint.bezierCurveTo(19, 16, 15, 26, 18, 44);
  paint.bezierCurveTo(20, 54, 15, 56, 16, 66);
  paint.lineTo(17, long);
  paint.fill();
  paint.strokeStyle = "#1c0f07";
  paint.lineWidth = 2.4;
  paint.lineCap = "round";
  paint.beginPath();
  paint.moveTo(0, 0);
  paint.quadraticCurveTo(1, -6, sway * 3, -11);
  paint.stroke();
  if (lit > 0.05) {
    const tip = 46 * lit * flame;
    for (const [grow, colour] of [[1, "#ff9f2e"], [0.62, "#fff3c9"]] as const) {
      const lean = sway * 13 * grow;
      paint.fillStyle = colour;
      paint.beginPath();
      paint.moveTo(lean, -6 - tip * grow);
      paint.bezierCurveTo(12 * grow + lean * 0.4, -24 * grow, 11 * grow, -5, 0, -5);
      paint.bezierCurveTo(-11 * grow, -5, -12 * grow + lean * 0.4, -24 * grow, lean, -6 - tip * grow);
      paint.fill();
    }
  }
  paint.restore();
}
/** Onde a vela fica na tela: o pé dela, e o quanto cresce perto de quem olha. */
export const standOf = (flame: Flame, width: number, base: number) => ({ x: width / 2 + flame.x * width * 0.36, y: base - Math.max(0, flame.y) * base * 0.12, size: 0.86 + flame.near * 0.4 });
