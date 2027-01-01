import { createLoop, onSize } from "../loop";
import { createSheet, rgbOf } from "../sheet";
import { DEEP, KEY, lensOf, MOST, show, type Lens } from "./view";

export type Paint = {
  /** A sala: parede, chão, luminária, céu lá fora, lua. */
  wall: string;
  wood: string;
  lamp: string;
  sky: string;
  moon: string;
  /** A pista: o ar, a luz e quem dança. */
  haze: string;
  light: string;
  crowd: string;
  ivory: string;
  gap: string;
};
/** O estado de cada quadro, contado por quem toca. */
export type Frame = {
  /** De 0, a sala, a 1, a pista. */
  turn: number;
  /** Segundos desde o último bumbo e o quanto a música está subindo. */
  beat: number;
  rise: number;
  /** De 0 a 1, o brilho de cada faixa agora. */
  glow: Float32Array;
};

const ROWS = 128;
/** Linhas de memória por segundo: o quanto a luz anda pela faixa. */
const PACE = 40;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform sampler2D trail;
uniform vec3 eye; uniform vec2 tilt; uniform float zoom, aspect, half_, side, lanes, head, turn, time, beat, rise, rays, black, foot;
uniform vec3 wall, wood, lamp, sky, moon, haze, light, ivory, gap;
const float DEEP = ${DEEP.toFixed(1)}; const float KEY = ${KEY.far.toFixed(2)};
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 ball() { float t = smoothstep(0.1, 0.95, turn); return mix(vec3(1.9, 4.3, 26.0), vec3(0.0, 3.55, 6.2), 1.0 - pow(1.0 - t, 2.2)); }
float ballSize() { return mix(1.75, 0.62, smoothstep(0.1, 0.95, turn)); }
/** As manchas de luz que o globo espalha, vistas a partir dele. */
float specks(vec3 p, vec3 b) {
  vec3 d = normalize(p - b);
  float round = atan(d.z, d.x) + time * 0.22; float tall = acos(clamp(d.y, -1.0, 1.0));
  float row = floor(tall * 7.6); float count = max(6.0, floor(46.0 * sin((row + 0.5) / 7.6)));
  float spot = round / 6.2831853 * count + row * 0.37;
  vec2 cell = vec2(fract(spot) - 0.5, fract(tall * 7.6) - 0.5);
  float keep = step(0.42, hash(vec2(mod(floor(spot), count), row)));
  return keep * smoothstep(0.3, 0.06, length(cell * vec2(1.0, 1.15)));
}
/** Até onde cada faixa já esticou: o meio sai na frente. */
float reach(float lane) { float off = abs(lane + 0.5 - lanes * 0.5) / lanes * 2.0; return KEY + (DEEP - KEY) * smoothstep(0.0, 1.0, turn * 1.75 - 0.12 - off * 0.55); }
float played(float lane, float ago) { return texture(trail, vec2((lane + 0.5) / ${MOST.toFixed(1)}, fract((head - ago * ${PACE.toFixed(1)}) / ${ROWS.toFixed(1)}))).r; }
vec3 outside(vec3 ray, float open) {
  vec3 night = mix(sky * 1.25, sky * 0.55, clamp(ray.y * 2.2, 0.0, 1.0));
  float col = floor(ray.x / ray.z * 26.0); float high = 0.02 + hash(vec2(col, 3.0)) * 0.13;
  float roof = ray.y / ray.z;
  vec2 pane = vec2(fract(ray.x / ray.z * 104.0), fract(roof * 120.0));
  float lit = step(0.72, hash(vec2(floor(ray.x / ray.z * 104.0), floor(roof * 120.0)))) * step(0.3, pane.x) * step(0.35, pane.y);
  vec3 town = mix(sky * 0.32, lamp, lit * 0.55);
  vec3 seen = roof < high ? town : night;
  return mix(seen, haze, open);
}
void main() {
  vec2 s = vec2((at.x * 2.0 - 1.0) * aspect, at.y * 2.0 - 1.0) / zoom;
  vec3 ray = normalize(vec3(s.x, tilt.x + s.y * tilt.y, tilt.y - s.y * tilt.x));
  float open = smoothstep(0.12, 0.8, turn);
  float swell = exp(-beat * 5.0) * open;
  vec3 b = ball(); float size = ballSize();
  float room = 5.2;
  // A primeira parede que o olhar encontra.
  float far = (DEEP - eye.z) / ray.z; int part = 0;
  float down = ray.y < 0.0 ? -eye.y / ray.y : 1e5; if (down < far) { far = down; part = 1; }
  float up = ray.y > 0.0 ? (room - eye.y) / ray.y : 1e5; if (up < far) { far = up; part = 2; }
  float left = (sign(ray.x) * side - eye.x) / ray.x; if (left < far) { far = left; part = 3; }
  vec3 p = eye + ray * far;
  vec3 torch = vec3(-side * 0.72, 2.05, 7.6);
  float warm = (1.0 - open) * 5.5 / (1.0 + dot(p - torch, p - torch) * 0.72);
  float gone = 1.0 - exp(-max(0.0, far - 2.0) * 0.085);
  vec3 c;
  if (part == 1) {
    // Chão: tábuas na sala, espelho escuro na pista.
    float plank = floor(p.x * 2.2); float grain = noise(vec2(p.x * 26.0, p.z * 1.6 + plank * 7.0));
    vec3 boards = wood * (0.78 + 0.22 * grain) * (0.86 + 0.18 * hash(vec2(plank, floor(p.z * 0.6 + hash(vec2(plank, 1.0)) * 4.0))));
    boards *= 1.0 - 0.4 * smoothstep(0.46, 0.5, abs(fract(p.x * 2.2) - 0.5));
    c = mix(boards * 0.42, haze * 0.32, open) + boards * lamp * warm * 0.5;
    float place = (p.x + half_) / (2.0 * half_) * lanes; float lane = floor(place);
    if (abs(p.x) < half_ && p.z > -0.02 && p.z < reach(lane)) {
      float along = p.z - KEY;
      float wide = lanes / (2.0 * half_);
      float soft = fwidth(place) * 0.75;
      float edge = min(fract(place), 1.0 - fract(place));
      float line = smoothstep(0.018 * wide / 1.6 + soft, 0.018 * wide / 1.6, edge);
      float now = played(lane, 0.02);
      vec3 key = ivory * (0.5 + 0.3 * (1.0 - open)) + ivory * lamp * warm * 0.35;
      key *= 1.0 - 0.16 * now * (1.0 - open);
      key *= 0.94 + 0.06 * smoothstep(0.0, 0.12, p.z);
      vec3 path = mix(haze * 0.62, ivory, 0.13 + 0.07 * swell);
      float ago = max(0.0, along) / 5.6;
      float hot = played(lane, ago) * exp(-max(0.0, along) * 0.1);
      float glow = hot * (0.5 + 0.5 * smoothstep(0.5, 0.18, abs(fract(place) - 0.5)));
      float beyond = smoothstep(0.0, 0.3, along);
      vec3 body = mix(key, path, beyond * open);
      body = mix(body, mix(light, ivory, 0.55 + 0.35 * hot) * 1.12, glow * mix(0.38 * now, 1.0, beyond) * mix(0.55, 1.0, open));
      body = mix(body, light, now * (1.0 - beyond) * 0.5);
      c = mix(body, gap, line * mix(1.0, 0.7, open * beyond));
      c += light * hot * beyond * open * 0.38;
      // As pretas ficam só no teclado.
      if (black > 0.5 && p.z < KEY && p.z > KEY * 0.4) {
        float near = floor(place + 0.5); float mid = abs(place - near);
        int which = int(mod(near - 1.0, 7.0));
        if (near > 0.5 && near < lanes - 0.5 && which != 2 && which != 6 && mid < 0.3) {
          float shine = smoothstep(0.2, 0.05, abs(mid - 0.17)) * 0.14 + smoothstep(KEY * 0.44, KEY * 0.4, p.z) * 0.16;
          float hit = played(near - 1.0 + 15.0, 0.02);
          c = mix(gap * 0.7 + vec3(shine) * (0.4 + warm), light, hit * 0.75);
        }
      }
    } else if (abs(p.x) < half_ + 0.3 && p.z > -0.9 && p.z < KEY + 0.12) c = mix(c * 0.4, gap * 0.8, 0.7);
    if (p.z < -0.02) c = gap * (0.7 + 0.5 * smoothstep(-0.05, -0.02, p.z)) + lamp * warm * 0.03;
    // O reflexo do globo no chão encerado.
    vec3 bounce = reflect(ray, vec3(0, 1, 0)); vec3 to = b - p; float line = length(to - bounce * dot(to, bounce));
    c += moon * smoothstep(size * 1.7, 0.0, line) * 0.24 * open;
  } else {
    vec3 paint = part == 2 ? wall * 0.72 : wall * (p.y < 1.05 ? 0.78 : 1.0) * (0.96 + 0.05 * noise(p.xy * 3.0 + p.z));
    float rail = part == 2 ? 0.0 : smoothstep(0.035, 0.0, abs(p.y - 1.05));
    c = paint * 0.34 + paint * lamp * warm * (part == 2 ? 0.5 : 0.95) + rail * lamp * warm * 0.12;
    if (part == 0) {
      // A janela cresce até a parede inteira ir embora.
      vec2 mid = vec2(0.9 * (1.0 - open), 2.42); vec2 big = mix(vec2(1.5, 1.1), vec2(9.0, 6.0), smoothstep(0.2, 1.0, open));
      vec2 q = abs(p.xy - mid) - big; float frame = max(q.x, q.y);
      vec2 bars = abs(p.xy - mid); float cross_ = min(bars.x, abs(bars.y - 0.3));
      float shut = 1.0 - smoothstep(0.0, 0.5, open);
      if (frame < 0.0) {
        c = outside(ray, open);
        float bar = max(smoothstep(0.05, 0.035, cross_), 0.0) * shut;
        c = mix(c, wall * 0.5 + lamp * warm * 0.25, bar);
      } else if (frame < 0.12) c = mix(wall * 0.62 + lamp * warm * 0.4, haze, open);
    }
    c = mix(c, haze * (part == 2 ? 0.45 : 0.8), open * (part == 0 ? 0.0 : 0.94));
    // A cúpula e o pé da luminária.
  }
  // Luminária de chão, no canto: a cúpula acesa e o pé.
  float reachT = (torch.z - eye.z) / ray.z;
  if (reachT > 0.0 && reachT < far + 0.4 && open < 0.98) {
    vec3 l = eye + ray * reachT - torch; float taper = 0.34 + (0.3 - l.y) * 0.32;
    float shade = smoothstep(0.02, -0.02, abs(l.y) - 0.3) * smoothstep(0.02, -0.02, abs(l.x) - taper);
    float pole = smoothstep(0.03, 0.015, abs(l.x)) * step(l.y, -0.3) * step(-2.05, l.y);
    c = mix(c, gap, pole * (1.0 - open));
    c = mix(c, lamp * (1.12 - 0.3 * abs(l.x) / taper), shade * (1.0 - open));
    c += lamp * exp(-dot(l, l) * 1.3) * 0.32 * (1.0 - open);
  }
  // Lua na sala, globo na pista: a mesma bola.
  vec3 o = eye - b; float bb = dot(o, ray); float cc = dot(o, o) - size * size; float disc = bb * bb - cc;
  bool clear_ = b.z < DEEP || part == 0;
  if (disc > 0.0 && clear_) {
    vec3 n = normalize(o + ray * (-bb - sqrt(disc)));
    float spin = atan(n.z, n.x) + time * 0.22; float lat = asin(clamp(n.y, -1.0, 1.0));
    vec2 tile = vec2(spin * 9.0 * max(0.2, cos(floor(lat * 9.0 + 0.5) / 9.0)), lat * 9.0);
    vec2 cell = abs(fract(tile) - 0.5);
    float seam = smoothstep(0.5, 0.42, max(cell.x, cell.y));
    float flash = pow(hash(floor(tile)), 3.0);
    vec3 mirror = mix(gap, moon, 0.25 + 0.75 * flash) * seam * (0.75 + 0.35 * max(0.0, n.y));
    vec3 rock = moon * (0.92 - 0.2 * smoothstep(0.45, 0.7, noise(n.xy * 2.6 + 4.0))) * (0.75 + 0.35 * -n.z);
    vec2 q = abs(p.xy - vec2(0.9 * (1.0 - open), 2.42)) - mix(vec2(1.5, 1.1), vec2(9.0, 6.0), smoothstep(0.2, 1.0, open));
    vec2 bars = abs(p.xy - vec2(0.9 * (1.0 - open), 2.42));
    float hidden = b.z > DEEP ? step(0.0, max(q.x, q.y)) + smoothstep(0.05, 0.035, min(bars.x, abs(bars.y - 0.3))) * (1.0 - smoothstep(0.0, 0.5, open)) : 0.0;
    c = mix(c, mix(rock, mirror, smoothstep(0.35, 0.75, open)), clamp(1.0 - hidden, 0.0, 1.0) * smoothstep(0.0, 0.02 * size * size, disc));
  } else if (clear_) {
    float ring = length(o + ray * -bb) - size;
    // Enquanto a lua está lá fora, o brilho dela também fica atrás da parede.
    vec2 q = abs(p.xy - vec2(0.9 * (1.0 - open), 2.42)) - mix(vec2(1.5, 1.1), vec2(9.0, 6.0), smoothstep(0.2, 1.0, open));
    float seen = b.z > DEEP ? step(max(q.x, q.y), 0.0) : 1.0;
    c += moon * exp(-ring * mix(1.1, 2.4, open)) * mix(0.16, 0.2 + 0.12 * swell, open) * seen;
  }
  if (open > 0.01) {
    float power = open * (0.75 + 0.3 * swell + 0.35 * rise);
    float gap2 = length(p - b);
    if (!(disc > 0.0 && b.z < DEEP)) c += mix(light, moon, 0.55) * specks(p, b) * power * 0.55 * exp(-gap2 * 0.07) * (part == 1 ? 0.8 : 1.0);
    // Feixes no ar: a mesma mancha, lida em alguns pontos do caminho.
    float air = 0.0; float jitter = hash(gl_FragCoord.xy + fract(time) * 61.0);
    for (float i = 0.0; i < rays; i++) { vec3 q = eye + ray * mix(1.5, min(far, 14.0), (i + jitter) / rays); air += specks(q, b) * exp(-length(q - b) * 0.24); }
    if (rays > 0.0) c += light * air / rays * power * 0.85;
    c = mix(c, haze * (1.0 + 0.16 * swell), gone * open * 0.55);
  }
  c += (hash(gl_FragCoord.xy + fract(time) * 17.0) - 0.5) * 0.018;
  // O pé da tela é a madeira do piano, onde moram os textos.
  colour = vec4(c, 1.0);
}`;

type Dancer = { x: number; z: number; tall: number; lean: number; late: number; arms: number };
/** Quem chega para dançar: dos lados e no fundo, para o meio continuar à vista. */
const crowdOf = (wall: number): Dancer[] =>
  Array.from({ length: 17 }, (_, at) => {
    const luck = (salt: number) => (Math.sin(at * 127.1 + salt * 311.7) * 43758.5453) % 1;
    const side = at % 2 ? 1 : -1;
    const back = at > 9;
    return { x: back ? (((at - 10) / 6) * 2 - 1) * wall * 0.8 : side * wall * (0.5 + Math.abs(luck(1)) * 0.34), z: back ? 8.6 + luck(2) * 0.6 : 4 + Math.floor(at / 2) * 0.85, tall: 1.55 + Math.abs(luck(3)) * 0.3, lean: luck(4), late: at * 0.9, arms: Math.abs(luck(5)) };
  }).sort((a, b) => b.z - a.z);

function drawDancer(paint: CanvasRenderingContext2D, size: number, { tall, lean, arms, late }: Dancer, swing: number, bounce: number, lift: number) {
  const unit = size * tall;
  const limb = (wide: number, ...points: number[]) => {
    paint.lineWidth = wide * unit;
    paint.beginPath();
    for (let at = 0; at < points.length; at += 2) paint.lineTo(points[at] * unit, -points[at + 1] * unit);
    paint.stroke();
  };
  const dip = bounce * 0.035;
  const hip = swing * 0.05 + lean * 0.02;
  const chest = hip * 0.3 - swing * 0.02;
  limb(0.085, -0.09, 0, -0.1 + hip * 0.4, 0.25 - dip * 0.4, hip - 0.045, 0.5 - dip);
  limb(0.085, 0.1, 0, 0.11 + hip * 0.5, 0.25 - dip * 0.4, hip + 0.045, 0.5 - dip);
  limb(0.17, hip, 0.53 - dip, chest, 0.76 - dip);
  limb(0.13, chest - 0.055, 0.79 - dip, chest + 0.055, 0.79 - dip);
  // Os braços sobem com a música: cada um tem o seu limite.
  const up = Math.min(1, lift * (0.35 + arms * 1.7));
  for (const side of [-1, 1]) {
    const pull = Math.max(0, up - (side > 0 ? 0 : 0.18));
    const wave = Math.sin(late + swing * 2 * side) * 0.03;
    const elbow = [chest + side * (0.17 + 0.02 * pull), 0.62 + 0.24 * pull - dip];
    limb(0.052, chest + side * 0.085, 0.8 - dip, elbow[0], elbow[1], chest + side * (0.14 - 0.02 * pull) + wave, 0.52 + 0.55 * pull - dip + wave);
  }
  paint.beginPath();
  paint.ellipse((chest + lean * 0.02) * unit, -(0.93 - dip * 1.2) * unit, 0.055 * unit, 0.068 * unit, lean * 0.2, 0, 7);
  paint.fill();
}

export function mountFloor(host: HTMLElement, { paint, still, look }: { paint: Paint; still: boolean; look(seconds: number): Frame }) {
  const canvas = document.createElement("canvas");
  const front = document.createElement("canvas");
  front.style.cssText = "position:absolute;inset:0;pointer-events:none";
  host.append(canvas, front);
  const sheet = createSheet(canvas, FRAGMENT);
  const trail = sheet.table("trail", 0, MOST, ROWS);
  const over = front.getContext("2d")!;
  let lens: Lens = lensOf(1, 1, 0.2);
  let [lanes, black, foot] = [8, false, 0.2];
  let crowd: Dancer[] = [];
  let [width, height, clock, head] = [1, 1, 0, 0];
  let level = 0;
  let colours = paint;
  const row = new Uint8Array(MOST);

  const tint = () => {
    sheet.set(Object.fromEntries(Object.entries(colours).map(([name, hex]) => [name, rgbOf(hex)])));
  };
  const fit = () => {
    const dense = Math.min(devicePixelRatio, [1.5, 1.1, 0.8, 0.6][level]);
    sheet.size(Math.round(width * dense), Math.round(height * dense));
    const sharp = Math.min(devicePixelRatio, 2);
    front.width = Math.round(width * sharp);
    front.height = Math.round(height * sharp);
    over.setTransform(sharp, 0, 0, sharp, 0, 0);
    lens = lensOf(width, height, foot);
    crowd = crowdOf(lens.wall);
    sheet.set({ eye: lens.eye, tilt: lens.tilt, zoom: lens.zoom, aspect: lens.aspect, half_: lens.half, side: lens.wall, foot });
  };
  tint();
  const unsize = onSize(host, (wide, high) => {
    [width, height] = [wide, high];
    fit();
  });
  const loop = createLoop({
    levels: 4,
    onLevel(next) {
      level = next;
      fit();
    },
    step(seconds) {
      const { turn, beat, rise, glow } = look(seconds);
      clock += still ? 0 : seconds;
      // Cada linha da memória guarda um instante: a luz da faixa é o passado andando para o fundo.
      const from = Math.floor(head);
      head += seconds * PACE;
      for (let at = 0; at < MOST; at++) row[at] = Math.min(255, glow[at] * 255);
      for (let at = from + 1; at <= Math.floor(head); at++) trail.row(at % ROWS, row);
      sheet.set({ lanes, black: black ? 1 : 0, head: Math.floor(head) + 0.5, turn, time: clock, beat, rise, rays: [12, 7, 4, 0][level] });
      sheet.draw();

      over.clearRect(0, 0, width, height);
      const here = Math.min(1, Math.max(0, (turn - 0.55) / 0.35));
      if (here <= 0) return;
      over.fillStyle = over.strokeStyle = colours.crowd;
      over.lineCap = over.lineJoin = "round";
      const bounce = still ? 0 : Math.exp(-beat * 4.5);
      for (const dancer of crowd) {
        const spot = show(lens, dancer.x, 0, dancer.z);
        const size = spot.size * height;
        // Eles chegam subindo do escuro, os do fundo primeiro.
        const arrive = Math.min(1, Math.max(0, here * 1.8 - (9 - dancer.z) * 0.12));
        if (!arrive) continue;
        over.save();
        over.globalAlpha = arrive;
        over.translate(spot.x * width, spot.y * height + (1 - arrive) * size * 0.4);
        drawDancer(over, size, dancer, still ? dancer.lean : Math.sin(clock * 3.2 + dancer.late), bounce, 0.1 + rise * 0.9 + (turn > 0.97 ? 0.5 : 0));
        over.restore();
      }
    },
  });
  return {
    get lens() {
      return lens;
    },
    paint(next: Paint) {
      colours = next;
      tint();
    },
    /** Quantas faixas, se há teclas pretas e quanto do pé da tela os textos ocupam. */
    keys(count: number, sharps: boolean, below: number) {
      [lanes, black] = [count, sharps];
      if (Math.abs(below - foot) < 0.005) return;
      foot = below;
      fit();
    },
    stop() {
      loop.stop();
      unsize();
      sheet.stop();
      canvas.remove();
      front.remove();
    },
  };
}
export type FloorView = ReturnType<typeof mountFloor>;
