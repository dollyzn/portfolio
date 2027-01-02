import { createSheet } from "../sheet";
import type { Hit, Part } from "./score";

/** A cor de cada parte da música. É a mesma na mesa e nos botões. */
export const INKS: Record<Part, string> = { kick: "#ff5a36", bass: "#8a6bff", chords: "#ffb42e", hat: "#6fe9ff", piano: "#ff7cc4", clap: "#a6f25c", organ: "#ff9a5c", voice: "#7db4ff" };
const rgb = (hex: string) => [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 1.6);
export const RAYS = 40;
const THINGS = 8;
const RINGS = 22;
const WIRES = 4;

const FRAGMENT = `#version 300 es
precision highp float; in vec2 at; out vec4 colour;
uniform sampler2D pic; uniform sampler2D rims; uniform vec2 size; uniform vec4 fit; uniform float time; uniform float dim; uniform float grainy;
uniform vec4 things[${THINGS}]; uniform vec4 inks[${THINGS}]; uniform vec4 moods[${THINGS}];
uniform vec4 rings[${RINGS}]; uniform vec4 ringInks[${RINGS}];
uniform vec4 wires[${WIRES}]; uniform vec4 wireA[${WIRES}]; uniform vec4 wireB[${WIRES}];
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 p = vec2(at.x, 1.0 - at.y) * size; vec2 push = vec2(0.0); vec3 crest = vec3(0.0);
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = rings[i]; if (r.w <= 0.0) continue;
    vec2 away = p - r.xy; float d = length(away); float x = (d - r.z) / r.w; if (abs(x) > 3.0) continue;
    float band = exp(-x * x); float k = ringInks[i].a;
    push += away / max(d, 1.0) * x * band * k * r.w * 0.55;
    crest += ringInks[i].rgb * band * k * (0.75 + 0.25 * x);
  }
  vec2 uv = (p + push) * fit.xy + fit.zw;
  vec3 base = texture(pic, uv).rgb; base = mix(vec3(dot(base, vec3(0.3, 0.59, 0.11))), base, 1.12); base *= base;
  float keep = 0.0; vec3 lamp = vec3(0.0); vec3 line = vec3(0.0);
  for (int i = 0; i < ${THINGS}; i++) {
    float on = inks[i].a; if (on <= 0.003) continue;
    vec4 o = things[i]; vec4 m = moods[i]; vec2 away = p - o.xy; float d = length(away); if (d > o.z * 9.0 + 60.0) continue;
    float turn = atan(away.y, away.x) - o.w; float rim = texture(rims, vec2(fract(turn / 6.28318531) * ${(RAYS / (RAYS + 1)).toFixed(6)} + ${(0.5 / (RAYS + 1)).toFixed(6)}, (float(i) + 0.5) / ${THINGS}.0)).r * 4.0 * o.z;
    float e = d - rim; vec3 ink = inks[i].rgb;
    keep = max(keep, smoothstep(5.0, -4.0, e) * on);
    // A poça de luz na mesa: cresce com a nota e abre com o filtro.
    float wide = o.z * (0.9 + m.y * 1.1) + 22.0; float pool = exp(-max(0.0, e) / wide);
    lamp += ink * pool * on * (0.34 + m.x * 1.5) * smoothstep(-6.0, 4.0, e);
    line += ink * (exp(-abs(e - 2.0) / 1.6) * (0.55 + m.x * 0.9) + exp(-abs(e - 2.0) / (7.0 + 9.0 * m.x)) * (0.12 + 0.5 * m.x)) * on;
    // O giro: um arco fino por fora, com uma bolinha onde o objeto aponta.
    if (m.z > 0.5) {
      float orbit = o.z * 1.32 + 15.0; float way = atan(away.y, away.x) + 1.57079633; float a = atan(sin(way), cos(way)); float to = m.w;
      float inside = to >= 0.0 ? step(0.0, a) * step(a, to) : step(a, 0.0) * step(to, a);
      float track = smoothstep(1.6, 0.4, abs(d - orbit)); line += ink * track * (inside * 0.75 + 0.1 * smoothstep(2.5, 2.3, abs(a))) * on;
      vec2 knob = o.xy + orbit * vec2(sin(to), -cos(to)); line += (ink * 0.6 + 0.4) * smoothstep(5.6, 4.2, distance(p, knob)) * on;
    }
  }
  for (int i = 0; i < ${WIRES}; i++) {
    float live = wireA[i].a; if (live <= 0.003) continue;
    vec2 a = wires[i].xy, b = wires[i].zw - wires[i].xy; float far = max(1.0, length(b)); vec2 dir = b / far; vec2 q = p - a; float t = dot(q, dir) / far; if (t < 0.0 || t > 1.0) continue;
    float side = dot(q, vec2(-dir.y, dir.x)); float amp = wireB[i].a; float env = sin(t * 3.14159265);
    vec3 ink = mix(wireA[i].rgb, wireB[i].rgb, t);
    for (int k = 0; k < 3; k++) { float off = env * amp * sin(t * (9.0 + float(k) * 4.0) - time * (15.0 + float(k) * 5.0) + float(k) * 2.1); line += ink * (exp(-abs(side - off) / 1.5) * 0.75 + exp(-abs(side - off) / 9.0) * 0.14) * live * (1.0 - float(k) * 0.28); }
  }
  vec2 v = at - 0.5; float edge = 1.0 - dot(v, v) * 0.75;
  vec3 seen = base * mix(dim * edge, 1.0, keep) + base * lamp * (4.6 - dim * 5.4) + lamp * 0.035 + crest * (base * 1.5 + 0.06) + line;
  seen = seen / (1.0 + max(0.0, max(seen.r, max(seen.g, seen.b)) - 0.75) * 0.7);
  colour = vec4(sqrt(max(seen, 0.0)) + (hash(p + fract(time)) - 0.5) * grainy, 1.0);
}`;

export type Lit = { id: number; part: Part; x: number; y: number; radius: number; angle: number; outline: readonly (readonly [number, number])[]; live: boolean; /** De 0 a 1: o quanto o filtro está aberto. */ open: number; turn: number; round: boolean };
type Ring = { x: number; y: number; born: number; wide: number; speed: number; life: number; loud: number; ink: number[] };
/** Cada parte mexe na mesa do seu jeito: o bumbo empurra tudo, o prato só arrepia. */
const WAVES: Partial<Record<Hit["sound"], readonly [wide: number, speed: number, life: number, loud: number]>> = {
  kick: [0.055, 0.95, 0.85, 1],
  bass: [0.07, 0.42, 0.8, 0.6],
  stab: [0.03, 0.55, 0.8, 0.5],
  clap: [0.018, 1.1, 0.45, 0.55],
  rim: [0.01, 0.8, 0.35, 0.45],
  hat: [0.006, 0.5, 0.22, 0.3],
  open: [0.009, 0.5, 0.4, 0.36],
  shaker: [0.005, 0.4, 0.2, 0.24],
  piano: [0.014, 0.36, 1.1, 0.5],
  organ: [0.02, 0.4, 0.7, 0.45],
  voice: [0.045, 0.28, 1.4, 0.45],
};

/** A mesa com as luzes: serve igual para a imagem da câmera e para a mesa desenhada. */
export function createLight(canvas: HTMLCanvasElement, still: boolean) {
  const sheet = createSheet(canvas, FRAGMENT);
  const { gl } = sheet;
  const program = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram;
  const place = (name: string) => gl.getUniformLocation(program, name);
  const spots = Object.fromEntries(["things", "inks", "moods", "rings", "ringInks", "wires", "wireA", "wireB"].map((name) => [name, place(`${name}[0]`)]));
  const data = { things: new Float32Array(THINGS * 4), inks: new Float32Array(THINGS * 4), moods: new Float32Array(THINGS * 4), rings: new Float32Array(RINGS * 4), ringInks: new Float32Array(RINGS * 4), wires: new Float32Array(WIRES * 4), wireA: new Float32Array(WIRES * 4), wireB: new Float32Array(WIRES * 4) };
  const picture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, picture);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.MIRRORED_REPEAT);
  for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, way, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 16, 14, 255]));
  gl.uniform1i(place("pic"), 1);
  const rims = sheet.table("rims", 0, RAYS + 1, THINGS);
  const row = new Uint8Array(RAYS + 1);
  let rings: Ring[] = [];
  /** O brilho de cada objeto agora, e o quanto ele já acendeu. */
  const glow = new Map<number, { beat: number; on: number }>();
  const strings = new Map<string, { on: number; amp: number }>();
  let [clock, unit, wide, tall] = [0, 1, 1, 1];
  return {
    size(width: number, height: number, sharp: number) {
      [wide, tall] = [width, height];
      unit = Math.max(Math.min(width, height), Math.max(width, height) * 0.62);
      sheet.size(Math.round(width * sharp), Math.round(height * sharp));
    },
    /** A imagem de baixo. Cobre a tela inteira, cortando o que sobra. */
    show(source: HTMLVideoElement | HTMLCanvasElement) {
      const [w, h] = source instanceof HTMLVideoElement ? [source.videoWidth, source.videoHeight] : [source.width, source.height];
      if (!w || !h) return;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      const k = Math.max(wide / w, tall / h);
      sheet.set({ fit: [1 / (w * k), 1 / (h * k), 0.5 - wide / (w * k * 2), 0.5 - tall / (h * k * 2)] });
    },
    hit(one: Lit, hit: Hit) {
      const mine = glow.get(one.id);
      if (mine) mine.beat = Math.max(mine.beat, hit.sound === "pad" ? 0.8 : 0.35 + hit.loud * 0.65);
      const wave = WAVES[hit.sound];
      if (!wave || still) return;
      const [w, speed, life, loud] = wave;
      rings.push({ x: one.x, y: one.y, born: clock, wide: w * unit, speed: speed * unit, life, loud: loud * (0.4 + hit.loud * 0.6) * (one.part === "kick" ? 1 : 0.5 + one.open * 0.5), ink: rgb(INKS[one.part]) });
      if (rings.length > RINGS) rings = rings.slice(-RINGS);
    },
    draw(seconds: number, things: readonly Lit[], links: readonly (readonly [number, number])[], dim: number) {
      clock += seconds;
      for (const values of Object.values(data)) values.fill(0);
      for (const id of glow.keys()) if (!things.some((one) => one.id === id)) glow.delete(id);
      things.slice(0, THINGS).forEach((one, at) => {
        const mine = glow.get(one.id) ?? { beat: 0, on: 0 };
        glow.set(one.id, mine);
        mine.on += (Number(one.live) - mine.on) * Math.min(1, seconds * (one.live ? 9 : 5));
        mine.beat *= Math.exp(-seconds * (one.part === "chords" || one.part === "voice" ? 2.6 : one.part === "bass" ? 4.5 : 7));
        data.things.set([one.x, one.y, one.radius, one.angle], at * 4);
        data.inks.set([...rgb(INKS[one.part]), mine.on], at * 4);
        data.moods.set([mine.beat, one.open, one.round ? 0 : 1, one.turn], at * 4);
        for (let ray = 0; ray <= RAYS; ray++) row[ray] = Math.min(255, (Math.hypot(...one.outline[ray % RAYS]) / (4 * one.radius)) * 255);
        rims.row(at, row);
      });
      rings = rings.filter(({ born, life }) => clock - born < life);
      rings.forEach(({ x, y, born, wide, speed, life, loud, ink }, at) => {
        const part = (clock - born) / life;
        data.rings.set([x, y, (clock - born) * speed * (1 - part * 0.28), wide * (0.7 + part * 0.6)], at * 4);
        data.ringInks.set([...ink, loud * (1 - part) ** 1.6 * Math.min(1, part * 12)], at * 4);
      });
      const now = new Set(links.map(([a, b]) => `${a} ${b}`));
      for (const key of now) if (!strings.has(key)) strings.set(key, { on: 0, amp: unit * 0.05 });
      let at = 0;
      for (const [key, string] of strings) {
        const [one, two] = key.split(" ").map((id) => things.find((thing) => String(thing.id) === id));
        string.on += (Number(now.has(key)) - string.on) * Math.min(1, seconds * 7);
        if (!one || !two || (!now.has(key) && string.on < 0.02)) {
          strings.delete(key);
          continue;
        }
        const loud = Math.max(glow.get(one.id)!.beat, glow.get(two.id)!.beat);
        string.amp += (unit * (0.006 + loud * 0.042) - string.amp) * Math.min(1, seconds * 14);
        if (at >= WIRES) break;
        const far = Math.max(1, Math.hypot(two.x - one.x, two.y - one.y));
        const [dx, dy] = [(two.x - one.x) / far, (two.y - one.y) / far];
        data.wires.set([one.x + dx * one.radius * 0.5, one.y + dy * one.radius * 0.5, two.x - dx * two.radius * 0.5, two.y - dy * two.radius * 0.5], at * 4);
        data.wireA.set([...rgb(INKS[one.part]), string.on], at * 4);
        data.wireB.set([...rgb(INKS[two.part]), still ? 1 : string.amp], at * 4);
        at++;
      }
      for (const [name, values] of Object.entries(data)) gl.uniform4fv(spots[name], values);
      sheet.set({ size: [wide, tall], time: still ? 0 : clock, dim, grainy: still ? 0 : 0.014 });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    stop: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
export type Light = ReturnType<typeof createLight>;
