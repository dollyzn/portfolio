/** A rua lá fora, sempre fora de foco: só manchas de luz. Por isso uma tela pequena basta. */
export type Hour = { high: string; low: string; wall: string; far: string; lights: readonly string[]; cars: readonly [string, string]; /** O vidro embaçado. */ mist: [number, number, number]; glow: number };

const WIDE = 420;
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function createStreet(hour: Hour) {
  const sharp = document.createElement("canvas");
  const paint = sharp.getContext("2d")!;
  const soft = document.createElement("canvas");
  const wash = soft.getContext("2d")!;
  let colours = hour;
  let [width, height] = [1, 1];
  type Light = { x: number; y: number; size: number; colour: number; beat: number };
  let lights: Light[] = [];
  let cars: { x: number; lane: 0 | 1; pace: number; size: number }[] = [];

  const disc = (x: number, y: number, size: number, colour: string, loud: number) => {
    const fill = paint.createRadialGradient(x, y, 0, x, y, size);
    fill.addColorStop(0, colour);
    fill.addColorStop(0.72, colour);
    fill.addColorStop(0.92, colour);
    fill.addColorStop(1, "transparent");
    paint.globalAlpha = loud;
    paint.fillStyle = fill;
    paint.fillRect(x - size, y - size, size * 2, size * 2);
  };
  return {
    sharp,
    soft,
    paint(next: Hour) {
      colours = next;
    },
    size(wide: number, high: number) {
      width = sharp.width = WIDE;
      height = sharp.height = Math.round((WIDE * high) / wide);
      soft.width = 40;
      soft.height = Math.max(20, Math.round((40 * high) / wide));
      const random = dice(77);
      const scale = Math.max(1, height / 300);
      lights = Array.from({ length: 46 }, () => ({ x: random() * width, y: height * (0.16 + random() * 0.56), size: (5 + random() ** 2 * 17) * scale, colour: Math.floor(random() * 99), beat: random() * 9 }));
      cars = Array.from({ length: 7 }, (_, at) => ({ x: random() * width, lane: (at % 2) as 0 | 1, pace: 9 + random() * 16, size: (8 + random() * 6) * scale }));
    },
    draw(time: number) {
      const sky = paint.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, colours.high);
      sky.addColorStop(0.66, colours.low);
      sky.addColorStop(1, colours.wall);
      paint.globalAlpha = 1;
      paint.globalCompositeOperation = "source-over";
      paint.fillStyle = sky;
      paint.fillRect(0, 0, width, height);
      // Prédios: três blocos que a distância apagou.
      const random = dice(31);
      for (let layer = 0; layer < 2; layer++) {
        paint.fillStyle = layer ? colours.wall : colours.far;
        paint.globalAlpha = 0.75;
        for (let x = -10; x < width; ) {
          const wide = 34 + random() * 60;
          const tall = height * (0.28 + random() * (layer ? 0.2 : 0.34));
          paint.fillRect(x, height * 0.78 - tall, wide, tall + height * 0.3);
          x += wide + random() * (layer ? 40 : 14);
        }
      }
      paint.globalCompositeOperation = "lighter";
      for (const { x, y, size, colour, beat } of lights) disc(x, y, size, colours.lights[colour % colours.lights.length], colours.glow * (0.75 + 0.25 * Math.sin(time * 0.6 + beat)));
      for (const car of cars) {
        const way = car.lane ? -1 : 1;
        const x = ((((car.x + time * car.pace * way) % (width + 80)) + width + 80) % (width + 80)) - 40;
        const y = height * (car.lane ? 0.83 : 0.89);
        for (const by of [0, car.size * 1.5]) disc(x + by, y, car.size, colours.cars[car.lane], colours.glow * 1.3);
        // O asfalto molhado devolve a luz.
        paint.globalAlpha = colours.glow * 0.3;
        paint.fillStyle = colours.cars[car.lane];
        paint.fillRect(x - car.size * 0.4, y + car.size, car.size * 2.4, height * 0.12);
      }
      paint.globalAlpha = 1;
      paint.globalCompositeOperation = "source-over";
      wash.imageSmoothingQuality = "high";
      wash.drawImage(sharp, 0, 0, soft.width, soft.height);
    },
  };
}
