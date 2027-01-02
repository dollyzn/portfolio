export type Tone = {
  /** A minha parede, em volta da janela, e a moldura. */
  wall: string;
  frame: string;
  /** O vapor no vidro. */
  mist: [number, number, number];
  /** A sala do outro lado. */
  back: string;
  stripe: string;
  lamp: string;
  glow: string;
  plant: string;
  shelf: string;
  hand: [number, number, number];
};
export const TONES: Record<"light" | "dark", Tone> = {
  light: { wall: "#f4b9a7", frame: "#fff6ea", mist: [0.86, 0.94, 0.93], back: "#1d7a72", stripe: "#25908a", lamp: "#ffd24a", glow: "#ffe9a0", plant: "#0e4a46", shelf: "#f08a5d", hand: [1, 0.55, 0.42] },
  dark: { wall: "#2b1320", frame: "#7a3b3f", mist: [0.34, 0.42, 0.5], back: "#4a1f3d", stripe: "#58284a", lamp: "#ffb84a", glow: "#ff9a4a", plant: "#26102a", shelf: "#b0503f", hand: [1, 0.62, 0.45] },
};

/** A sala do outro lado: papel de parede, uma luminária acesa e uma planta. Serve inteira, no vidro limpo, e miúda, atrás do vapor. */
export function drawRoom(canvas: HTMLCanvasElement, tone: Tone, aspect: number) {
  const tall = canvas.height;
  const wide = canvas.width;
  const c = canvas.getContext("2d")!;
  c.setTransform(wide / aspect, 0, 0, tall, 0, 0);
  c.fillStyle = tone.back;
  c.fillRect(0, 0, aspect, 1);
  c.fillStyle = tone.stripe;
  for (let x = 0.02; x < aspect; x += 0.09) c.fillRect(x, 0, 0.045, 1);
  const lamp = aspect * 0.76;
  const light = c.createRadialGradient(lamp, 0.36, 0.02, lamp, 0.36, 0.62);
  light.addColorStop(0, tone.glow);
  light.addColorStop(0.25, `${tone.glow}88`);
  light.addColorStop(1, `${tone.glow}00`);
  c.fillStyle = light;
  c.fillRect(0, 0, aspect, 1);
  // A luminária pende do teto.
  c.fillStyle = tone.plant;
  c.fillRect(lamp - 0.004, 0, 0.008, 0.25);
  c.fillStyle = tone.lamp;
  c.beginPath();
  c.moveTo(lamp - 0.13, 0.38);
  c.quadraticCurveTo(lamp - 0.11, 0.24, lamp, 0.24);
  c.quadraticCurveTo(lamp + 0.11, 0.24, lamp + 0.13, 0.38);
  c.fill();
  // Uma estante com livros, e a planta que passa da beirada dela.
  const left = aspect * 0.06;
  c.fillStyle = tone.shelf;
  c.fillRect(0, 0.62, aspect * 0.52, 0.024);
  [[0, 0.16, tone.lamp], [0.05, 0.2, tone.hand], [0.095, 0.14, tone.glow], [0.15, 0.18, tone.shelf]].forEach(([x, high, colour]) => {
    c.fillStyle = typeof colour === "string" ? colour : `rgb(${(colour as number[]).map((one) => Math.round(one * 255)).join(" ")})`;
    c.fillRect(left + (x as number), 0.62 - (high as number), 0.038, high as number);
  });
  c.fillStyle = tone.shelf;
  c.fillRect(left + 0.25, 0.55, 0.1, 0.07);
  c.fillStyle = tone.plant;
  for (let leaf = 0; leaf < 9; leaf++) {
    const turn = -Math.PI / 2 + (leaf - 4) * 0.36;
    c.save();
    c.translate(left + 0.3, 0.56);
    c.rotate(turn);
    c.beginPath();
    c.ellipse(0.11, 0, 0.1, 0.022, 0, 0, 7);
    c.fill();
    c.restore();
  }
}
