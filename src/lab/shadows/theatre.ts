import { createLoop, onSize } from "../loop";
import { drawBeast, drawHand, GAIT } from "./beasts";
import { BEASTS, createHold, handFor, palmOf, poseOf, type Beast, type Spot } from "./hands";

export type Light = { glow: string; wall: string; edge: string; print: string; shelf: string; rim: string; shadow: number; candle: boolean };
type Sounds = { burn(seconds: number): void; born(beast: Beast): void; parade(seconds: number): void; snuff(): void };
type Options = {
  light: Light;
  still: boolean;
  sounds: Sounds;
  onBorn(beast: Beast, found: number): void;
  onEnd(): void;
};
type Alive = { beast: Beast; x: number; y: number; from: number; age: number; face: 1 | -1; step: number };

/** O tempo, em segundos, para a mão derreter e virar bicho. */
const MELT = 0.62;
/** Unidades por segundo no desfile, e o lugar de cada um na fila. */
const PACE = 118;
const LINE: [Beast, number, number][] = [["dog", 0, 0], ["rabbit", 190, 0], ["ox", 420, 0], ["turtle", 446, 98], ["giraffe", 690, 0], ["bird", 95, 205]];
const TAIL = 830;

const layer = (host: HTMLElement, name: string) => {
  const canvas = document.createElement("canvas");
  canvas.className = name;
  host.append(canvas);
  return { canvas, paint: canvas.getContext("2d", { alpha: name === "lab-shadows-wall" ? false : name === "lab-shadows-candle" })! };
};

export function mountTheatre(host: HTMLElement, { light: first, still, sounds, onBorn, onEnd }: Options) {
  let light = first;
  const wall = layer(host, "lab-shadows-wall");
  const crowd = layer(host, "lab-shadows-cast");
  const near = layer(host, "lab-shadows-cast");
  const candle = layer(host, "lab-shadows-candle");
  const night = document.createElement("div");
  night.className = "lab-shadows-night";
  host.append(night);

  let [width, height, ratio, ground, scale, palm] = [1, 1, 1, 1, 1, 1];
  const drawWall = () => {
    const { paint, canvas } = wall;
    paint.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const middle = { x: width / 2, y: ground * 0.52 };
    const reach = Math.max(ground * 0.95, Math.min(width * 0.62, ground * 1.5));
    const pool = paint.createRadialGradient(middle.x, middle.y, reach * 0.06, middle.x, middle.y, reach);
    pool.addColorStop(0, light.glow);
    pool.addColorStop(0.5, light.wall);
    pool.addColorStop(1, light.edge);
    paint.fillStyle = pool;
    paint.fillRect(0, 0, width, height);
    // Papel de parede: uma trama de ogivas com uma gota no meio, quase apagada.
    const cell = Math.max(72, Math.min(120, width / 12));
    const tall = cell * 1.5;
    paint.fillStyle = paint.strokeStyle = light.print;
    paint.lineWidth = cell * 0.045;
    for (let column = -1; column * cell < width + cell; column++)
      for (let row = -1; row * tall < ground + tall; row++) {
        const [x, y] = [column * cell, (row + (column % 2 ? 0.5 : 0)) * tall];
        paint.beginPath();
        paint.moveTo(x, y);
        paint.bezierCurveTo(x, y + tall * 0.25, x + cell, y + tall * 0.25, x + cell, y + tall * 0.5);
        paint.moveTo(x, y);
        paint.bezierCurveTo(x, y + tall * 0.25, x - cell, y + tall * 0.25, x - cell, y + tall * 0.5);
        paint.stroke();
        const [cx, cy, drop] = [x, y + tall * 0.5, cell * 0.2];
        paint.beginPath();
        paint.moveTo(cx, cy - drop * 1.5);
        paint.bezierCurveTo(cx + drop * 1.3, cy, cx + drop * 0.7, cy + drop, cx, cy + drop);
        paint.bezierCurveTo(cx - drop * 0.7, cy + drop, cx - drop * 1.3, cy, cx, cy - drop * 1.5);
        paint.fill();
      }
    // O friso onde os bichos andam.
    const wood = paint.createLinearGradient(0, ground, 0, height);
    wood.addColorStop(0, light.shelf);
    wood.addColorStop(1, light.edge);
    paint.fillStyle = wood;
    paint.fillRect(0, ground, width, height);
    const rim = paint.createRadialGradient(middle.x, ground, 0, middle.x, ground, reach);
    rim.addColorStop(0, light.rim);
    rim.addColorStop(1, light.shelf);
    paint.fillStyle = rim;
    paint.fillRect(0, ground, width, Math.max(5, scale * 6));
  };
  const drawCandle = (time: number, lit: number) => {
    const { paint, canvas } = candle;
    paint.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint.clearRect(0, 0, canvas.width, canvas.height);
    if (!light.candle || width < 900) return;
    const [wide, tall] = [canvas.width / ratio, canvas.height / ratio];
    const x = wide / 2;
    const top = tall * 0.42;
    const sway = still ? 0 : Math.sin(time * 2.3) * 2 + Math.sin(time * 5.1) * 1.2;
    if (lit > 0.02) {
      const halo = paint.createRadialGradient(x, top - 26, 2, x, top - 26, Math.min(wide / 2, top - 26));
      halo.addColorStop(0, `rgb(255 214 140 / ${0.75 * lit})`);
      halo.addColorStop(1, "rgb(255 190 90 / 0)");
      paint.fillStyle = halo;
      paint.fillRect(0, 0, wide, tall);
    }
    const wax = paint.createLinearGradient(0, top, 0, tall);
    wax.addColorStop(0, lit > 0.3 ? "#ffe9bd" : "#8b7a5c");
    wax.addColorStop(0.45, "#c99a56");
    wax.addColorStop(1, "#4a2c17");
    paint.fillStyle = wax;
    paint.beginPath();
    paint.moveTo(x - 17, tall);
    paint.lineTo(x - 16, top + 3);
    paint.quadraticCurveTo(x, top - 5, x + 16, top + 2);
    paint.lineTo(x + 17, tall);
    paint.fill();
    paint.strokeStyle = "#1c0f07";
    paint.lineWidth = 2.4;
    paint.beginPath();
    paint.moveTo(x, top);
    paint.quadraticCurveTo(x + 1, top - 6, x + sway * 0.3, top - 11);
    paint.stroke();
    if (lit < 0.05) return;
    const tip = 46 * lit + (still ? 0 : Math.sin(time * 7.3) * 2);
    for (const [grow, colour] of [[1, "#ff9f2e"], [0.62, "#fff3c9"]] as const) {
      paint.fillStyle = colour;
      paint.beginPath();
      paint.moveTo(x + sway * grow, top - 6 - tip * grow);
      paint.bezierCurveTo(x + 12 * grow, top - 24 * grow, x + 11 * grow, top - 5, x, top - 5);
      paint.bezierCurveTo(x - 11 * grow, top - 5, x - 12 * grow, top - 24 * grow, x + sway * grow, top - 6 - tip * grow);
      paint.fill();
    }
  };
  const stopSizing = onSize(host, (nextWidth, nextHeight) => {
    [width, height] = [nextWidth, nextHeight];
    ratio = Math.min(devicePixelRatio, 1.5);
    ground = Math.round(height * (height > width ? 0.54 : 0.8));
    scale = Math.min(height / 580, width / 430);
    palm = Math.min(height * 0.155, width * 0.22);
    for (const { canvas } of [wall, crowd, near]) [canvas.width, canvas.height] = [Math.round(width * ratio), Math.round(height * ratio)];
    [candle.canvas.width, candle.canvas.height] = [Math.round(300 * ratio), Math.round(height * 0.3 * ratio)];
    candle.canvas.style.height = `${height * 0.3}px`;
    drawWall();
  });

  const hold = createHold();
  /** A mão na tela: o lugar, de 0 a 1, e o desenho dela, medido em palmos. */
  const hand = { x: 0.42, y: 0.62, size: 1, seen: 1, shape: handFor("rest"), into: handFor("rest") as Spot[], toX: 0.42, toY: 0.62 };
  /** A pose pedida por um botão ou um toque. Vence a câmera até virar bicho. */
  let asked: Beast | null = null;
  let camera = false;
  let seeing = 0;
  let pose: Beast | null = null;
  let melting: { beast: Beast; age: number; x: number; y: number; hand: Spot[]; face: 1 | -1 } | null = null;
  let alive: Alive[] = [];
  const found = new Set<Beast>();
  /** Sozinha, a mão mostra o primeiro bicho: quem chega entende só de olhar. */
  let demo = 1.1;
  let act: "play" | "wait" | "parade" | "dark" = "play";
  let clock = 0;
  let time = 0;
  let lit = 0;

  const place = () => hand.shape.map(({ x, y }) => ({ x: hand.x * width + x * palm * hand.size, y: hand.y * ground * 1.02 + y * palm * hand.size }));
  const span = () => width / scale + TAIL;

  const birth = (beast: Beast) => {
    melting = { beast, age: 0, x: hand.x * width, y: hand.y * ground, hand: place(), face: hand.x < 0.5 ? 1 : -1 };
    asked = null;
    if (!camera) hand.into = handFor("rest");
    found.add(beast);
    sounds.born(beast);
    onBorn(beast, found.size);
    if (found.size === BEASTS.length) [act, clock] = ["wait", 0];
  };
  const drawAlive = (paint: CanvasRenderingContext2D, one: Alive) => {
    const flies = one.beast === "bird";
    const settle = Math.min(1, one.age / 0.55);
    const y = flies ? one.y : one.from + (ground - one.from) * settle * settle;
    paint.globalAlpha = still ? Math.max(0, Math.min(1, one.age * 2, (3.4 - one.age) * 2)) : 1;
    drawBeast(paint, one.beast, one.x, y + 1.5, scale, one.face, one.step, time);
    paint.globalAlpha = 1;
  };

  const loop = createLoop({
    step(seconds) {
      time += seconds;
      clock += seconds;
      lit += ((act === "dark" ? 0 : 1) - lit) * (1 - Math.exp(-seconds * (act === "dark" ? 2.6 : 2)));
      if (act !== "dark") sounds.burn(seconds);

      // A mão persegue o lugar pedido e muda de pose dedo por dedo.
      if (demo > 0 && act === "play") {
        demo -= seconds;
        if (demo <= 0) asked = "rabbit";
      }
      const follow = 1 - Math.exp(-seconds * (camera ? 24 : 15));
      hand.x += (hand.toX - hand.x) * follow;
      hand.y += (hand.toY - hand.y) * follow;
      const goal = asked ? handFor(asked) : hand.into;
      const bend = 1 - Math.exp(-seconds * (camera && !asked ? 26 : 13));
      hand.shape = hand.shape.map((spot, at) => ({ x: spot.x + (goal[at].x - spot.x) * bend, y: spot.y + (goal[at].y - spot.y) * bend }));
      const away = act !== "play" || (camera && !asked && time - seeing > 0.5);
      hand.seen += ((away || melting ? 0 : 1) - hand.seen) * (1 - Math.exp(-seconds * (melting ? 30 : 7)));

      if (act === "play" && !melting) {
        const beast = hold.tick(asked ?? (camera && !away ? pose : null), seconds);
        if (beast) birth(beast);
      }

      near.paint.setTransform(1, 0, 0, 1, 0, 0);
      near.paint.fillStyle = "#fff";
      near.paint.fillRect(0, 0, near.canvas.width, near.canvas.height);
      near.paint.setTransform(ratio, 0, 0, ratio, 0, 0);
      let melt = (hold.part ** 2) * 0.42;
      if (hand.seen > 0.02 && !melting) {
        near.paint.globalAlpha = hand.seen;
        drawHand(near.paint, place(), palm * hand.size, height);
        near.paint.globalAlpha = 1;
      }
      if (melting) {
        melting.age += seconds;
        const part = Math.min(1, melting.age / MELT);
        melt = 0.42 * (1 - part) + Math.sin(part * Math.PI) * 0.75;
        near.paint.globalAlpha = Math.max(0, 1 - part * 1.5);
        drawHand(near.paint, melting.hand, palm * hand.size, height);
        near.paint.globalAlpha = Math.min(1, part * 1.6);
        const { beast, x, y, face } = melting;
        const bottom = beast === "bird" ? y : Math.min(ground, y + GAIT[beast].tall * scale * 0.5);
        drawBeast(near.paint, beast, x, bottom + 1.5, scale * (0.8 + part * 0.2), face, beast === "rabbit" ? 4 : 0.6, time);
        near.paint.globalAlpha = 1;
        if (part >= 1) {
          alive.push({ beast, x, y: bottom, from: bottom, age: 0, face, step: beast === "rabbit" ? 4 : 0.6 });
          melting = null;
        }
      }
      // Desfocar e endurecer a borda junta as duas sombras como se fossem líquidas.
      near.canvas.style.filter = `blur(${(2.4 + melt * 15).toFixed(1)}px) contrast(${(1 + melt * 9).toFixed(2)})`;

      crowd.paint.setTransform(1, 0, 0, 1, 0, 0);
      crowd.paint.fillStyle = "#fff";
      crowd.paint.fillRect(0, 0, crowd.canvas.width, crowd.canvas.height);
      crowd.paint.setTransform(ratio, 0, 0, ratio, 0, 0);
      alive = alive.filter((one) => {
        one.age += seconds;
        const { speed, steps, tall } = GAIT[one.beast];
        if (still) return one.age < 3.4 && (drawAlive(crowd.paint, one), true);
        const go = Math.min(1, one.age / 0.8) * speed * seconds;
        one.x += go * scale * one.face;
        one.step += (go / 100) * steps * Math.PI * 2 * (one.beast === "bird" ? 0.75 : 1);
        if (one.beast === "bird") one.y -= seconds * scale * 42;
        drawAlive(crowd.paint, one);
        return one.x > -tall * scale && one.x < width + tall * scale;
      });

      if (act === "wait" && !melting && clock > 2.6 && (!alive.length || clock > 6)) {
        [act, clock] = ["parade", 0];
        sounds.parade(still ? 5 : span() / PACE - 1);
      }
      if (act === "parade") {
        const far = clock * PACE;
        for (const [beast, back, up] of LINE) {
          const x = still ? width / 2 + (380 - back) * scale * Math.min(1, width / scale / 1000) : (far - back - 60) * scale;
          const steps = beast === "turtle" ? 0 : (far / 100) * Math.max(0.95, GAIT[beast].steps) * Math.PI * 2 * (beast === "bird" ? 1.3 : 1);
          crowd.paint.globalAlpha = still ? Math.min(1, clock) : 1;
          drawBeast(crowd.paint, beast, x, ground + 1.5 - up * scale, beast === "turtle" ? scale * 0.62 : scale, 1, still ? 0.6 : steps, time);
        }
        crowd.paint.globalAlpha = 1;
        if (clock > (still ? 6 : span() / PACE)) {
          [act, clock] = ["dark", 0];
          sounds.snuff();
          onEnd();
        }
      }

      // A chama respira devagar; a sombra acompanha a luz, um nada.
      const breath = still ? 0 : Math.sin(time * 1.7) * 0.5 + Math.sin(time * 3.9 + 1) * 0.3 + Math.sin(time * 6.1) * 0.2;
      night.style.opacity = String(0.04 + breath * 0.022 + (1 - lit) * 0.92);
      crowd.canvas.style.transform = near.canvas.style.transform = `translate(${(breath * 1.6).toFixed(2)}px, 0) scale(${(1 + breath * 0.0022).toFixed(4)})`;
      crowd.canvas.style.opacity = near.canvas.style.opacity = String(light.shadow * Math.min(1, lit * 1.4));
      drawCandle(time, lit);
    },
  });

  return {
    paint(next: Light) {
      light = next;
      drawWall();
    },
    /** Cursor ou dedo, de 0 a 1 na tela. */
    point(x: number, y: number) {
      if (camera) return;
      hand.toX = Math.min(0.94, Math.max(0.06, x));
      hand.toY = Math.min(0.94, Math.max(0.3, (y * height) / ground));
    },
    nudge(x: number, y: number) {
      this.point(hand.toX + x, ((hand.toY + y) * ground) / height);
    },
    /** Faz a pose pedida ou, sem pedido, a próxima que falta. Com um bicho ainda saindo da mão, ela espera a vez. */
    pose(beast?: Beast) {
      if (act !== "play") return;
      demo = 0;
      asked = beast ?? BEASTS.find((one) => !found.has(one)) ?? "bird";
    },
    /** As mãos que a câmera viu, com a imagem ainda sem espelhar. */
    see(groups: readonly (readonly Spot[])[], tall: number) {
      if (!groups.length) return;
      demo = 0;
      seeing = time;
      const points = groups[0].map(({ x, y }) => ({ x: 1 - x, y: y * tall }));
      pose = poseOf(points);
      const size = palmOf(points);
      const middle = { x: (points[0].x + points[9].x) / 2, y: (points[0].y + points[9].y) / 2 };
      hand.into = points.map(({ x, y }) => ({ x: (x - middle.x) / size, y: (y - middle.y) / size }));
      hand.toX = 0.5 + (middle.x - 0.5) * 1.25;
      hand.toY = Math.max(0.24, middle.y / tall);
      hand.size += (Math.min(1.3, Math.max(0.8, size / 0.24)) - hand.size) * 0.2;
    },
    watch(on: boolean) {
      camera = on;
      pose = null;
      if (!on) Object.assign(hand, { into: handFor("rest"), size: 1 });
    },
    /** Acende de novo, com a parede vazia. */
    relight() {
      found.clear();
      alive = [];
      act = "play";
      demo = 0;
    },
    stop() {
      loop.stop();
      stopSizing();
      host.replaceChildren();
    },
  };
}
