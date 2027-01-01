import { createLoop, onSize } from "../loop";
import { dot, type Facing, type Vector } from "../senses/facing";
import { bodiesAt, phaseOf, precession, skyOf, vectorOf, type Body, type BodyId, type Place } from "./heavens";

export type Atlas = {
  stars: number[];
  names: [number, string, string][];
  figures: [string, string, number, number, number[][]][];
};
export type Inks = {
  /** Do alto do céu ao horizonte. */
  sky: readonly [string, string, string];
  ground: string;
  /** As letras dos pontos cardeais, por cima do chão. */
  wind: string;
  ink: string;
  line: string;
  milk: string;
  /** Da estrela mais azul à mais vermelha. */
  stars: readonly [string, string, string, string, string];
  moon: string;
  shade: string;
};
type Found = { kind: "body"; id: BodyId } | { kind: "star"; id: number };
export type Seen = ({ kind: "body"; id: BodyId; body: Body } | { kind: "star"; id: number }) & { /** Em graus: do norte para leste, e acima do horizonte. */ azimuth: number; altitude: number };

type Options = {
  inks: Inks;
  font: string;
  still: boolean;
  place: Place;
  time: number;
  pt: boolean;
  /** Os oito ventos, do norte para leste. */
  winds: readonly string[];
  bodyNames: Record<BodyId, string>;
  /** Para onde o celular aponta, se estiver ligado. */
  hold(): Facing | null;
  onFocus(seen: Seen | null): void;
  /** Onde fica, na tela, o que está em foco. */
  onSpot(x: number, y: number, shown: boolean): void;
  /** Uma constelação acendeu: a altura de cada estrela dela, de 0 a 1. */
  onFigure(heights: number[]): void;
};

const RAD = Math.PI / 180;
const { sin, cos, tan, hypot, PI, min, max, atan2, asin, abs, exp } = Math;
const cross = (a: Vector, b: Vector): Vector => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vector): Vector => {
  const far = hypot(...v) || 1;
  return [v[0] / far, v[1] / far, v[2] / far];
};
const mix = (a: Vector, b: Vector, part: number): Vector => unit([a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part, a[2] + (b[2] - a[2]) * part]);
export const towards = (azimuth: number, altitude: number): Vector => [sin(azimuth * RAD) * cos(altitude * RAD), cos(azimuth * RAD) * cos(altitude * RAD), sin(altitude * RAD)];
const azimuthOf = (v: Vector) => (atan2(v[0], v[1]) / RAD + 360) % 360;
const altitudeOf = (v: Vector) => asin(max(-1, min(1, v[2]))) / RAD;

/** Os montes do horizonte, em graus de altura. Fecham a volta sem emenda. */
const hills = (azimuth: number) => {
  const a = azimuth * RAD;
  return 1.6 + 1.1 * sin(3 * a + 1) + 0.8 * sin(7 * a + 2.2) + 0.35 * sin(17 * a) + 0.18 * sin(41 * a + 0.6);
};
/** Onde ficam as árvores, de forma espalhada e sempre igual. */
const TREES = Array.from({ length: 74 }, (_, at) => {
  const spin = (at * 137.508 + 24 * sin(at * 1.7)) % 360;
  return { azimuth: (spin + 360) % 360, tall: 1.5 + 2.4 * abs(sin(at * 12.9)), wide: 0.38 + 0.3 * abs(sin(at * 4.3)) };
});
/** A Via Láctea: manchas ao longo do plano da galáxia, mais cheias perto do centro. */
const MILK = (() => {
  const pole = vectorOf(192.86, 27.13);
  const centre = vectorOf(266.4, -28.94);
  const side = cross(pole, centre);
  return Array.from({ length: 230 }, (_, at) => {
    const turn = at * 137.508 * RAD;
    const core = (1 + cos(turn)) / 2;
    const off = (sin(at * 78.233) * 43758.5) % 1;
    const lift = off * abs(off) * (0.13 + 0.12 * core ** 3);
    const spot = unit([0, 1, 2].map((axis) => cos(turn) * centre[axis] + sin(turn) * side[axis] + lift * pole[axis]) as unknown as Vector);
    return { spot, size: 7 + 6 * abs(sin(at * 3.1)) + 5 * core ** 4, light: 0.07 + 0.09 * core ** 2 };
  });
})();
const LOOKS: Record<BodyId, { ink: string; size: number }> = {
  sun: { ink: "#ffd76a", size: 15 },
  moon: { ink: "#fff", size: 14 },
  mercury: { ink: "#d9cfc4", size: 3.4 },
  venus: { ink: "#fff3cf", size: 6 },
  mars: { ink: "#ff9566", size: 4.6 },
  jupiter: { ink: "#ffe0b0", size: 6.6 },
  saturn: { ink: "#f5d98f", size: 5.2 },
};

function dotOf(ink: string, core: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext("2d")!;
  const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, ink);
  glow.addColorStop(core, ink);
  glow.addColorStop(core + 0.12, `${ink}55`);
  glow.addColorStop(1, `${ink}00`);
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 64, 64);
  return canvas;
}

/** O céu de um lugar e de uma hora, em volta de quem olha. */
export function mountDome(host: HTMLElement, atlas: Atlas, options: Options) {
  const { still, hold, onFocus, onSpot, onFigure } = options;
  let { inks } = options;
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 size-full";
  host.append(canvas);
  const pen = canvas.getContext("2d")!;
  let [width, height, scale, middle] = [1, 1, 1, 0.46];
  const DENSITY = [2, 1.5, 1];
  let level = 0;
  const fit = () => {
    const ratio = min(devicePixelRatio, DENSITY[level]);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const unsize = onSize(host, (w, h) => {
    [width, height] = [w, h];
    // Em tela alta o rodapé come mais espaço: o centro sobe.
    middle = h > w ? 0.38 : 0.46;
    fit();
  });

  const count = atlas.stars.length / 4;
  const catalogue: Vector[] = [];
  const sizes = new Float32Array(count);
  const tints = new Uint8Array(count);
  for (let at = 0; at < count; at++) {
    const [ra, dec, magnitude, colour] = atlas.stars.slice(at * 4, at * 4 + 4);
    catalogue.push(vectorOf(ra / 100, dec / 100));
    sizes[at] = magnitude / 10;
    tints[at] = colour < 0 ? 0 : colour < 4 ? 1 : colour < 8 ? 2 : colour < 13 ? 3 : 4;
  }
  const figures = atlas.figures.map(([pt, latin, ra, dec, lines]) => {
    const paths = lines.map((flat) => Array.from({ length: flat.length / 2 }, (_, at) => vectorOf(flat[at * 2] / 100, flat[at * 2 + 1] / 100)));
    return { name: options.pt ? pt : latin, centre: vectorOf(ra / 100, dec / 100), paths, lit: 0, told: false };
  });

  let sprites: HTMLCanvasElement[] = [];
  let [milk, halo] = [dotOf("#ffffff", 0), dotOf("#ffffff", 0)];
  const paint = (next: Inks) => {
    inks = next;
    sprites = inks.stars.map((ink) => dotOf(ink, 0.2));
    milk = dotOf(inks.milk, 0);
    halo = dotOf(LOOKS.sun.ink, 0.02);
  };
  paint(inks);

  // O tempo e o lugar deslizam até o escolhido: dá para ver o céu girar.
  let place = options.place;
  let goal = { place: options.place, time: options.time };
  let time = options.time;
  let settled = "";
  let bodies: Body[] = [];
  let local: Vector[] = [];
  let toSky = skyOf(place, time);
  let age = precession(time);
  let sky: (star: Vector) => Vector = (star) => toSky(age(star));
  const arrange = () => {
    const key = `${place.lat},${place.lon},${time}`;
    if (key === settled) return;
    settled = key;
    toSky = skyOf(place, time);
    age = precession(time);
    const [ageing, turning] = [age, toSky];
    // As duas contas viram uma só matriz, aplicada nas milhares de estrelas.
    const axes = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((axis) => turning(ageing(axis)));
    const rows = [0, 1, 2].map((row) => axes.map((axis) => axis[row]) as unknown as Vector);
    sky = (star) => [dot(rows[0], star), dot(rows[1], star), dot(rows[2], star)];
    local = catalogue.map(sky);
    bodies = bodiesAt(time, place);
  };
  arrange();
  const bodySpot = (body: Body) => toSky(body.at);

  /** O mais brilhante que já passou do horizonte: é por ele que o passeio começa. */
  const best = () => {
    const shown = bodies.filter((body) => body.id !== "mercury" && altitudeOf(bodySpot(body)) > 12);
    const [first] = shown.sort((a, b) => (a.id === "sun" ? 1 : b.id === "sun" ? -1 : a.magnitude - b.magnitude));
    if (first && first.id !== "sun") return bodySpot(first);
    const star = local.findIndex((spot) => altitudeOf(spot) > 20 && altitudeOf(spot) < 75);
    return local[max(0, star)];
  };
  const first = best();
  // Baixo o bastante para o horizonte aparecer junto.
  const rise = min(width > height ? 40 : 46, altitudeOf(first));
  const view = { azimuth: azimuthOf(first) + (still ? 0 : 38), altitude: rise + (still ? 0 : 26), fov: still ? 78 : 110 };
  let aim: { azimuth: number; altitude: number } | null = still ? null : { azimuth: azimuthOf(first), altitude: rise };
  let wide = 78;
  let idle = !still;
  let yaw = 0;
  let held: { look: Vector; up: Vector } | null = null;
  let look: Vector = towards(view.azimuth, view.altitude);
  let up: Vector = [0, 0, 1];
  let right: Vector = [1, 0, 0];
  const point = { x: 0, y: 0, on: false };
  let focus: Found | null = null;
  let chosen = false;
  let opening = true;
  let lookedAt = 0;

  const face = (seconds: number) => {
    const facing = hold();
    if (facing) {
      aim = null;
      const [s, c] = [sin(yaw * RAD), cos(yaw * RAD)];
      const spin = (v: Vector): Vector => [v[0] * c + v[1] * s, v[1] * c - v[0] * s, v[2]];
      const [to, top] = [spin([-facing.out[0], -facing.out[1], -facing.out[2]]), spin(facing.up)];
      // Mão nenhuma é firme: o céu segue sem tremer, e corre quando o giro é grande.
      const part = held ? 1 - exp(-seconds * (9 + 60 * (1 - dot(held.look, to)) * 8)) : 1;
      held = { look: held ? mix(held.look, to, part) : to, up: held ? mix(held.up, top, part) : top };
      look = held.look;
      right = unit(cross(look, held.up));
      up = cross(right, look);
      view.azimuth = azimuthOf(look);
      view.altitude = max(-85, min(88, altitudeOf(look)));
      return;
    }
    held = null;
    if (aim) {
      const part = 1 - exp(-seconds * 1.9);
      const turn = ((aim.azimuth - view.azimuth + 540) % 360) - 180;
      view.azimuth += turn * part;
      view.altitude += (aim.altitude - view.altitude) * part;
      if (abs(turn) + abs(aim.altitude - view.altitude) < 0.15) aim = null;
    } else if (idle) view.azimuth += seconds * 0.7;
    look = towards(view.azimuth, view.altitude);
    right = [cos(view.azimuth * RAD), -sin(view.azimuth * RAD), 0];
    up = cross(right, look);
  };
  /** Da direção no céu para o ponto na tela. `z` abaixo de -0,3 está bem atrás. */
  const spot = (v: Vector) => {
    const z = dot(v, look);
    const k = (2 * scale) / max(1e-3, 1 + z);
    return { x: width / 2 + dot(v, right) * k, y: height * middle - dot(v, up) * k, z };
  };
  const inside = ({ x, y, z }: { x: number; y: number; z: number }, room = 40) => z > -0.3 && x > -room && y > -room && x < width + room && y < height + room;

  const bodyOf = (id: BodyId) => bodies.find((body) => body.id === id)!;
  const seenOf = (found: Found): Seen => {
    const v = found.kind === "body" ? bodySpot(bodyOf(found.id)) : local[found.id];
    const where = { azimuth: azimuthOf(v), altitude: altitudeOf(v) };
    return found.kind === "body" ? { ...found, body: bodyOf(found.id), ...where } : { ...found, ...where };
  };
  const nearest = (x: number, y: number, reach: number): Found | null => {
    let [found, best]: [Found | null, number] = [null, reach];
    for (const body of bodies) {
      const at = spot(bodySpot(body));
      const gap = hypot(at.x - x, at.y - y) - 14;
      if (at.z > 0 && gap < best) [found, best] = [{ kind: "body", id: body.id }, gap];
    }
    for (const [id] of atlas.names) {
      const at = spot(local[id]);
      const gap = hypot(at.x - x, at.y - y) + max(0, sizes[id]) * 5;
      if (at.z > 0 && gap < best) [found, best] = [{ kind: "star", id }, gap];
    }
    return found;
  };
  const tell = (next: Found | null) => {
    if (next?.id === focus?.id) return;
    focus = next;
    onFocus(next && seenOf(next));
  };

  const drawGround = () => {
    const outline = new Path2D();
    outline.rect(-9, -9, width + 18, height + 18);
    for (let azimuth = 0; azimuth < 360; azimuth += 1.5) {
      const { x, y } = spot(towards(azimuth, hills(azimuth)));
      if (azimuth) outline.lineTo(x, y);
      else outline.moveTo(x, y);
    }
    outline.closePath();
    // Olhando para cima, o chão é tudo que fica fora da volta; para baixo, é o que fica dentro.
    if (look[2] < 0) {
      const inner = new Path2D();
      for (let azimuth = 0; azimuth < 360; azimuth += 1.5) {
        const { x, y } = spot(towards(azimuth, hills(azimuth)));
        if (azimuth) inner.lineTo(x, y);
        else inner.moveTo(x, y);
      }
      inner.closePath();
      pen.fillStyle = inks.ground;
      pen.fill(inner);
    } else {
      pen.fillStyle = inks.ground;
      pen.fill(outline, "evenodd");
    }
    pen.beginPath();
    for (const { azimuth, tall, wide: broad } of TREES) {
      const foot = hills(azimuth) - 0.4;
      const [a, b, c] = [spot(towards(azimuth - broad, foot)), spot(towards(azimuth, foot + tall)), spot(towards(azimuth + broad, foot))];
      if (!inside(b)) continue;
      pen.moveTo(a.x, a.y);
      pen.quadraticCurveTo((a.x * 2 + b.x) / 3, (a.y + b.y * 2) / 3, b.x, b.y);
      pen.quadraticCurveTo((c.x * 2 + b.x) / 3, (c.y + b.y * 2) / 3, c.x, c.y);
    }
    pen.fill();
    pen.fillStyle = inks.wind;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    options.winds.forEach((wind, at) => {
      const place = spot(towards(at * 45, -3.4));
      if (!inside(place)) return;
      const lift = spot(towards(at * 45, 0));
      pen.save();
      pen.translate(place.x, place.y);
      pen.rotate(atan2(lift.x - place.x, place.y - lift.y));
      pen.font = `${at % 2 ? 15 : 25}px ${options.font}`;
      pen.fillText(wind, 0, 0);
      pen.restore();
    });
  };

  const drawMoon = (x: number, y: number, size: number, v: Vector) => {
    const { lit } = phaseOf(bodies);
    const sun = bodySpot(bodies[0]);
    const toward = spot(mix(v, sun, 0.01));
    pen.save();
    pen.translate(x, y);
    pen.rotate(atan2(toward.y - y, toward.x - x));
    pen.fillStyle = inks.shade;
    pen.beginPath();
    pen.arc(0, 0, size, 0, 2 * PI);
    pen.fill();
    pen.fillStyle = inks.moon;
    pen.beginPath();
    pen.arc(0, 0, size, -PI / 2, PI / 2);
    pen.ellipse(0, 0, abs(1 - 2 * lit) * size, size, 0, PI / 2, (3 * PI) / 2, lit < 0.5);
    pen.fill();
    // Os mares, só o bastante para ser a lua.
    pen.globalAlpha = 0.16;
    pen.fillStyle = inks.shade;
    pen.clip();
    for (const [mx, my, r] of [[0.3, -0.35, 0.3], [0.42, 0.12, 0.24], [-0.2, -0.3, 0.34], [-0.4, 0.1, 0.28]]) {
      pen.beginPath();
      pen.arc(mx * size, my * size, r * size, 0, 2 * PI);
      pen.fill();
    }
    pen.restore();
  };

  const draw = (now: number) => {
    scale = min(width, height * 1.1) / 2 / (2 * tan((view.fov * RAD) / 4));
    if (width > height) scale = max(scale, width / 2 / (2 * tan((min(150, view.fov * 1.75) * RAD) / 4)));
    // O claro do horizonte acompanha o horizonte, mesmo com o celular torto.
    const [low, high] = [spot(towards(view.azimuth, max(-60, view.altitude - 45))), spot(towards(view.azimuth, min(88, view.altitude + 45)))];
    const base = altitudeOf(look);
    const level = spot(unit([look[0], look[1], 0]));
    const way = unit([high.x - low.x, high.y - low.y, 0]);
    const reach = scale * 1.7;
    const [bx, by] = base > -80 && base < 80 ? [level.x, level.y] : [width / 2, base > 0 ? height * 1.6 : -height * 0.6];
    const wash = pen.createLinearGradient(bx, by, bx + way[0] * reach, by + way[1] * reach);
    wash.addColorStop(0, inks.sky[2]);
    wash.addColorStop(0.32, inks.sky[1]);
    wash.addColorStop(1, inks.sky[0]);
    pen.fillStyle = wash;
    pen.fillRect(0, 0, width, height);

    for (const { spot: cloud, size, light } of MILK) {
      const at = spot(sky(cloud));
      const r = size * RAD * scale * 1.5;
      if (!inside(at, r)) continue;
      pen.globalAlpha = light;
      pen.drawImage(milk, at.x - r, at.y - r, r * 2, r * 2);
    }

    // As constelações perto do centro se desenham, linha por linha.
    pen.lineCap = "round";
    const near = figures
      .map((figure) => ({ figure, v: sky(figure.centre) }))
      .filter(({ v }) => dot(v, look) > 0.7)
      .sort((a, b) => dot(b.v, look) - dot(a.v, look))
      .slice(0, 3);
    for (const figure of figures) {
      const rank = near.findIndex((one) => one.figure === figure);
      const wanted = rank === -1 ? 0 : 1;
      figure.lit = still ? wanted : figure.lit + (wanted - figure.lit) * (wanted ? 0.035 : 0.07);
      if (figure.lit < 0.02) {
        figure.told = false;
        continue;
      }
      if (rank === 0 && figure.lit > 0.2 && !figure.told) {
        figure.told = true;
        onFigure(figure.paths.flat().map((star) => max(0, sky(star)[2])));
      }
      const grown = min(1, figure.lit * 1.15);
      pen.strokeStyle = inks.line;
      pen.lineWidth = 1.4;
      pen.globalAlpha = 0.25 + 0.6 * figure.lit * (rank === 0 ? 1 : 0.7);
      pen.beginPath();
      for (const path of figure.paths) {
        const reached = grown * (path.length - 1);
        for (let at = 0; at < reached; at++) {
          const [a, b] = [spot(sky(path[at])), spot(sky(path[at + 1]))];
          if (a.z < 0 || b.z < 0) continue;
          const part = min(1, reached - at);
          const far = hypot(b.x - a.x, b.y - a.y) || 1;
          // A linha não encosta na estrela, como nos mapas antigos.
          const gap = min(0.3, 6 / far);
          if (part <= gap) continue;
          pen.moveTo(a.x + (b.x - a.x) * gap, a.y + (b.y - a.y) * gap);
          pen.lineTo(a.x + (b.x - a.x) * min(1 - gap, part), a.y + (b.y - a.y) * min(1 - gap, part));
        }
      }
      pen.stroke();
      const name = spot(sky(figure.centre));
      pen.globalAlpha = max(0, figure.lit * 1.3 - 0.3) * (rank === 0 ? 1 : 0.75);
      pen.fillStyle = inks.line;
      pen.textAlign = "center";
      pen.font = `${rank === 0 ? 20 : 16}px ${options.font}`;
      pen.fillText(figure.name, name.x, name.y);
    }

    const zoom = min(1.9, (74 / view.fov) ** 0.6) * min(1.5, max(1, width / 900));
    const faint = 4.4 + (110 - view.fov) / 22;
    for (let at = 0; at < count; at++) {
      const magnitude = sizes[at];
      if (magnitude > faint) break;
      const v = local[at];
      if (dot(v, look) < -0.1) continue;
      const place = spot(v);
      if (!inside(place, 12)) continue;
      const blink = still || magnitude > 2.6 ? 1 : 1 + 0.13 * sin(now / 170 + at * 9) * sin(now / 430 + at);
      const r = max(1.6, (8.8 - magnitude * 1.3) * zoom) * blink;
      pen.globalAlpha = min(1, max(0.35, 1.25 - magnitude * 0.16));
      pen.drawImage(sprites[tints[at]], place.x - r, place.y - r, r * 2, r * 2);
    }
    pen.globalAlpha = 1;

    // A lua por último: é ela que passa na frente do sol.
    const [sun, moon, ...planets] = bodies;
    for (const body of [...planets, sun, moon]) {
      const v = bodySpot(body);
      const at = spot(v);
      if (!inside(at, 200)) continue;
      const { ink, size } = LOOKS[body.id];
      const r = size * zoom;
      if (body.id === "sun") {
        pen.globalAlpha = 0.75;
        pen.drawImage(halo, at.x - r * 9, at.y - r * 9, r * 18, r * 18);
        pen.globalAlpha = 1;
      }
      if (body.id === "moon") drawMoon(at.x, at.y, r, v);
      else {
        pen.fillStyle = ink;
        pen.beginPath();
        pen.arc(at.x, at.y, r, 0, 2 * PI);
        pen.fill();
        if (body.id === "saturn") {
          pen.strokeStyle = ink;
          pen.lineWidth = 1.6;
          pen.beginPath();
          pen.ellipse(at.x, at.y, r * 2, r * 0.6, -0.35, 0, 2 * PI);
          pen.stroke();
        }
      }
      if (focus?.id !== body.id) {
        pen.fillStyle = inks.ink;
        pen.textAlign = "center";
        pen.font = `17px ${options.font}`;
        pen.fillText(options.bodyNames[body.id], at.x, at.y + r + 16);
      }
    }
    drawGround();
  };

  const step = (seconds: number, now: number) => {
    const ease = still ? 1 : 1 - exp(-seconds * 3.4);
    if (time !== goal.time) time = abs(goal.time - time) < 1500 ? goal.time : time + (goal.time - time) * ease;
    if (place !== goal.place) {
      const turn = ((goal.place.lon - place.lon + 540) % 360) - 180;
      const lat = goal.place.lat - place.lat;
      place = abs(turn) + abs(lat) < 0.02 ? goal.place : { lat: place.lat + lat * ease, lon: place.lon + turn * ease };
    }
    arrange();
    if (view.fov !== wide) view.fov += (wide - view.fov) * (still ? 1 : 1 - exp(-seconds * 2.6));
    face(seconds);
    draw(now);
    if (now - lookedAt > 90 || !lookedAt) {
      lookedAt = now;
      const under = point.on ? nearest(point.x, point.y, 34) : null;
      if (opening) {
        opening = false;
        // A primeira etiqueta é a do astro que abriu a vista.
        const body = bodies.find((one) => bodySpot(one).every((part, axis) => part === first[axis]));
        chosen = Boolean(body);
        if (body) tell({ kind: "body", id: body.id });
      } else if (under) {
        chosen = false;
        tell(under);
      } else if (!chosen) tell(nearest(width / 2, height * middle, min(width, height) * 0.3));
    }
    if (!focus) return onSpot(0, 0, false);
    // O planeta anda no céu com a hora: a direção é a de agora.
    const target = focus.kind === "body" ? bodySpot(bodyOf(focus.id)) : local[focus.id];
    const at = spot(target);
    const shown = inside(at, 0);
    if (!shown && !aim) chosen = false;
    onSpot(at.x, at.y, shown);
  };
  const loop = createLoop({
    step,
    heavy: true,
    levels: DENSITY.length,
    onLevel(next) {
      level = next;
      fit();
    },
  });

  const free = () => {
    aim = null;
    idle = false;
    chosen = false;
  };
  return {
    paint,
    /** Move a vista, em pixels arrastados. */
    drag(dx: number, dy: number) {
      free();
      const turn = 1 / scale / RAD;
      if (hold()) {
        yaw -= dx * turn;
        return;
      }
      view.azimuth -= (dx * turn) / max(0.25, cos(view.altitude * RAD));
      view.altitude = min(88, max(-80, view.altitude + dy * turn));
    },
    zoom(by: number) {
      wide = min(110, max(24, wide * by));
      idle = false;
    },
    hover(x: number, y: number, on: boolean) {
      Object.assign(point, { x, y, on });
    },
    /** Um toque escolhe o que estiver perto. */
    pick(x: number, y: number) {
      const found = nearest(x, y, 48);
      idle = false;
      chosen = Boolean(found);
      if (found) tell(found);
      return found;
    },
    /** Vira a cabeça até um astro. */
    visit(id: BodyId) {
      const v = bodySpot(bodyOf(id));
      free();
      if (hold()) return;
      aim = { azimuth: azimuthOf(v), altitude: max(-70, min(80, altitudeOf(v))) };
      if (still) Object.assign(view, aim);
      chosen = true;
      tell({ kind: "body", id });
    },
    /** De onde e de quando se olha. */
    go(next: { place: Place; time: number }) {
      goal = next;
      // Um salto de meses não precisa girar o céu centenas de vezes.
      if (abs(goal.time - time) > 1.6 * 86_400_000) time = goal.time - Math.sign(goal.time - time) * 5 * 3_600_000;
      if (focus) onFocus(seenOf(focus));
    },
    /** A bússola não achou o norte: começa de onde a vista estava. */
    align(facing: Facing) {
      yaw = view.azimuth - azimuthOf([-facing.out[0], -facing.out[1], -facing.out[2]]);
    },
    trust(degrees: number) {
      yaw = degrees;
    },
    get seen() {
      return focus && seenOf(focus);
    },
    /** Quem está de pé no céu agora, do mais alto ao mais baixo. */
    up: () => bodies.map((body) => ({ id: body.id, altitude: altitudeOf(bodySpot(body)) })),
    photo(lines: [string, string]) {
      const shot = document.createElement("canvas");
      Object.assign(shot, { width: canvas.width, height: canvas.height });
      const ink = shot.getContext("2d")!;
      ink.drawImage(canvas, 0, 0);
      const unitSize = shot.width / width;
      ink.scale(unitSize, unitSize);
      ink.fillStyle = inks.wind;
      ink.textAlign = "center";
      const big = min(40, width / 13);
      ink.font = `${big}px ${options.font}`;
      ink.fillText(lines[0], width / 2, height - big * 1.75);
      ink.font = `${big * 0.5}px ${options.font}`;
      ink.fillText(lines[1], width / 2, height - big * 0.85);
      return shot;
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
