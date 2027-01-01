import type { BeastId } from "./beasts.ts";
import type { Spot } from "./paper.ts";

const smooth = (from: number, to: number, value: number) => {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return part * part * (3 - 2 * part);
};
const spin = ({ x, y }: Spot, pivot: Spot, angle: number): Spot => {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return { x: pivot.x + (x - pivot.x) * cos - (y - pivot.y) * sin, y: pivot.y + (x - pivot.x) * sin + (y - pivot.y) * cos };
};
/** Um gesto que vem de vez em quando: quase sempre zero, e uma sacudida curta. */
const burst = (time: number, every: number, long: number) => {
  const at = time % every;
  return at < long ? Math.sin((at / long) * Math.PI) : 0;
};

/** Como o papel se mexe depois de vivo. `glad` sobe quando mexem com ele. As orelhas e o rabo dobram no vinco, sem sair do lugar. */
export function alive(id: BeastId, spot: Spot, time: number, glad: number): Spot {
  const side = Math.sign(spot.x) || 1;
  switch (id) {
    case "dog": {
      const flap = (burst(time, 3.1, 0.9) + glad) * Math.sin(time * 17) * 0.24 + Math.sin(time * 2.2) * 0.05;
      const ear = smooth(0.36, 0.44, Math.abs(spot.x)) * smooth(-0.02, 0.1, spot.y);
      return spin(spin(spot, { x: side * 0.38, y: 0 }, ear * flap * side), { x: 0, y: 0.9 }, Math.sin(time * 1.6) * 0.07);
    }
    case "cat": {
      const twitch = burst(time + (side > 0 ? 0 : 1.7), 3.4, 0.22) * 0.3 + glad * Math.sin(time * 9) * 0.1;
      const ear = smooth(-0.5, -0.62, spot.y);
      return spin(spin(spot, { x: side * 0.45, y: -0.5 }, ear * twitch * -side), { x: 0, y: 0 }, Math.sin(time * 0.9) * 0.05 + glad * 0.08 * Math.sin(time * 5));
    }
    case "fox": {
      const ear = smooth(-0.56, -0.68, spot.y);
      const tilt = (smooth(0.2, 0.5, (time * 0.45) % 1) - smooth(0.7, 0.95, (time * 0.45) % 1)) * 0.2 * (Math.floor(time * 0.45) % 2 ? 1 : -1);
      return spin(spin(spot, { x: side * 0.36, y: -0.56 }, ear * (burst(time, 2.6, 0.3) * 0.3 + glad * 0.2 * Math.sin(time * 14)) * side), { x: 0, y: 0 }, tilt);
    }
    case "fish": {
      const far = smooth(-1, 0.45, spot.x);
      return { x: spot.x, y: spot.y + Math.sin(time * (5 + glad * 7) - spot.x * 2.4) * (0.03 + 0.13 * far * far) };
    }
    case "whale": {
      // O corpo está de pé na folha: o rabo é o lado de cima.
      const tail = smooth(-0.1, -0.75, spot.y);
      return { x: spot.x + Math.sin(time * (1.7 + glad * 3)) * 0.14 * tail, y: spot.y };
    }
    case "swan": {
      const neck = smooth(-0.12, -0.3, spot.y);
      return spin(spot, { x: -0.1, y: -0.12 }, neck * (Math.sin(time * 1.1) * 0.09 + glad * 0.2 * Math.sin(time * 6)));
    }
  }
}

/** O passeio do bicho inteiro, em medidas dele: para o lado, para cima e a inclinação. */
export function stroll(id: BeastId, time: number, glad: number): { x: number; y: number; turn: number } {
  const hop = (every: number, high: number) => {
    const part = (time % every) / every;
    return part < 0.5 ? Math.sin(part * 2 * Math.PI) * high : 0;
  };
  const joy = glad * Math.abs(Math.sin(time * 8)) * 0.16;
  switch (id) {
    case "dog":
      return { x: Math.sin(time * 0.8) * 0.1, y: -hop(0.7, 0.05) - joy, turn: 0 };
    case "cat":
      return { x: 0, y: -joy * 0.5, turn: 0 };
    case "fox":
      return { x: Math.sin(time * 0.5) * 0.14, y: -hop(1.9, 0.08) - joy, turn: 0 };
    case "fish":
      return { x: Math.sin(time * 0.9) * 0.24, y: Math.sin(time * 1.4) * 0.08, turn: Math.cos(time * 0.9) * -0.05 };
    case "whale":
      return { x: Math.sin(time * 0.45) * 0.12, y: Math.sin(time * 1.1) * 0.07 - joy, turn: Math.sin(time * 1.1 + 1) * 0.05 };
    case "swan":
      return { x: Math.sin(time * 0.4) * 0.2, y: Math.sin(time * 1.5) * 0.025, turn: Math.sin(time * 1.5 + 0.6) * 0.03 };
  }
}
