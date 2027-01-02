import { createLoop, grain, onSize } from "../loop";
import { createSheet, rgbOf } from "../sheet";
import { NOTES, RING, type Kind } from "./protocol";

/**
 * A fogueira em pastel seco sobre papel escuro: a cor só pega no relevo do papel, e é o fogo que
 * decide o que se vê. Quem chega é uma faísca que ilumina o chão em volta.
 */
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform vec2 size, hearth; uniform float unit, time, heat, flare, still, lean, count;
uniform vec3 night, dusk, earth, leaf;
uniform vec4 sparks[${RING}]; uniform vec3 hues[${RING}]; uniform vec4 tails[${RING}];
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 3.1) * 0.15; }
float capsule(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r; }
// O giz: a cor só pega onde o papel tem relevo, e com mais força ela enche tudo.
vec3 chalk(vec3 under, vec3 tint, float force, float tooth) { return mix(under, tint, smoothstep(tooth * 0.9 - 0.12, tooth * 0.9 + 0.3, force)); }
void main() {
  vec2 px = at * size, p = (px - hearth) / unit;
  float clock = time * (1.0 - still * 0.85);
  // O papel: fibras finas e um grão maior, presos à tela.
  float tooth = noise(px / 1.7) * 0.55 + noise(vec2(px.x / 9.0, px.y / 1.6)) * 0.25 + noise(px / 4.3 + 9.0) * 0.2;
  float flicker = 0.88 + 0.12 * (noise(vec2(clock * 5.0, 1.0)) * 1.3 + noise(vec2(clock * 11.0, 5.0)) * 0.7 - 0.6);
  float warm = (0.35 + heat * 0.9 + flare * 0.35) * flicker;
  float ground = 0.62 + 0.05 * noise(vec2(p.x * 1.3, 2.0));
  vec3 c = mix(night, dusk, smoothstep(2.6, 0.1, p.y + cloud(p * 0.8 + 3.0) * 0.5));
  c *= 0.9 + 0.2 * smoothstep(0.35, 0.75, noise(vec2(p.x * 3.0 + p.y * 2.0, p.y * 11.0)));
  // Estrelas: pontas de giz.
  vec2 cell = floor(p * 5.5), part = fract(p * 5.5) - 0.5; float born = hash(cell);
  float star = step(0.86, born) * smoothstep(0.13, 0.03, length(part - (vec2(hash(cell + 3.0), hash(cell + 8.0)) - 0.5) * 0.6)) * (0.55 + 0.45 * sin(clock * (0.6 + born) + born * 60.0));
  c = chalk(c, vec3(0.96, 0.92, 0.82), star * smoothstep(0.9, 1.9, p.y) * 0.95, tooth);
  // As árvores: duas fileiras, e a da frente pega um pouco do fogo.
  for (float row = 0.0; row < 2.0; row++) {
    float x = p.x * (2.6 - row * 0.9) + row * 4.7;
    float id = floor(x), u = fract(x) - 0.5;
    float tall = 0.75 + row * 0.25 + hash(vec2(id, row)) * (0.7 + row * 0.35);
    float y = (p.y - ground + 0.1) / tall;
    float edge = (1.0 - y) * 0.52 * (0.75 + 0.25 * abs(fract(y * 6.0 + hash(vec2(id, 9.0))) - 0.5) * 2.0);
    float tree = smoothstep(0.03, -0.03, abs(u) - edge) * step(0.0, y) * step(y, 1.0);
    float lit = warm * exp(-length(p - vec2(0.0, 0.5)) * 1.05) * (0.55 + 0.45 * smoothstep(0.25, 0.75, cloud(vec2(p.x * 34.0 + p.y * 16.0 * sign(u), p.y * 9.0 - abs(u) * 14.0))));
    vec3 tone = mix(leaf * (0.35 + row * 0.16), vec3(0.95, 0.5, 0.25), clamp(lit * (0.6 + row * 0.5), 0.0, 0.62));
    c = mix(c, chalk(leaf * 0.22, tone, 0.62 + lit, tooth), tree);
  }
  // O chão: riscos que se abrem a partir do fogo, acesos perto dele.
  float soil = smoothstep(0.012, -0.012, p.y - ground);
  vec2 flat2 = vec2(p.x, (p.y + 0.16) * 2.6);
  float away = length(flat2);
  float turn = atan(flat2.y, flat2.x);
  float blade = noise(vec2(turn * 26.0, away * 4.5)) * 0.6 + noise(vec2(p.x * 30.0, p.y * 7.0 + p.x * 4.0)) * 0.4;
  float shine = warm / (0.55 + away * away * 1.15);
  vec3 floor2 = mix(earth * 0.5, mix(earth, leaf, 0.35), blade);
  floor2 = mix(floor2, vec3(1.0, 0.56, 0.24), clamp(shine * (0.35 + blade * 0.65), 0.0, 0.85));
  vec3 under = mix(earth * 0.34, vec3(0.55, 0.2, 0.1), clamp(shine * 0.6, 0.0, 1.0));
  c = mix(c, chalk(under, floor2, 0.42 + blade * 0.34 + shine * 0.5, tooth), soil);
  // Cada faísca também acende o chão debaixo dela.
  for (int i = 0; i < ${RING}; i++) {
    if (float(i) >= count) break;
    vec4 s = sparks[i];
    vec2 d = (px - vec2(s.x, tails[i].w)) / unit * vec2(1.0, 2.4);
    c += hues[i] * soil * exp(-dot(d, d) * 11.0) * (0.24 + s.w * 0.5) * (0.35 + blade);
  }
  // As pedras em volta da lenha.
  for (float n = 0.0; n < 13.0; n++) {
    float a = n / 13.0 * 6.2832 + 0.2;
    vec2 q = p - vec2(cos(a) * 0.4, sin(a) * 0.15 - 0.15);
    float r = 0.052 + hash(vec2(n, 4.0)) * 0.018;
    float d = length(q * vec2(1.0, 1.25)) - r;
    if (d > 0.0 || sin(a) > 0.55) continue;
    float face = clamp(0.5 + dot(normalize(q + 1e-4), normalize(vec2(-cos(a), 0.55 - sin(a)))) * 0.62, 0.0, 1.0);
    c = chalk(vec3(0.17, 0.12, 0.15), mix(vec3(0.36, 0.3, 0.36), vec3(1.0, 0.62, 0.32), face * warm), 0.58 + face * warm * 0.8, tooth);
  }
  // Quem está atrás do fogo vem antes dele; quem está na frente, depois.
  for (int pass = 0; pass < 2; pass++) {
    if (pass == 1) {
      // As chamas: o ar sobe torto, e a altura é o calor.
      float tall = 0.5 + heat * 1.05 + flare * 0.45;
      float y = (p.y + 0.03) / tall;
      if (y > -0.15 && y < 1.5) {
        float sway = (cloud(vec2(p.x * 2.0, y * 1.9 - clock * 1.25)) - 0.5) * (0.16 + y * 0.6) + lean * y * y * 0.6;
        float x = p.x + sway;
        float tongue = cloud(vec2(x * 4.6, y * 2.7 - clock * 2.3));
        // Três línguas de altura diferente, que nascem juntas na lenha.
        float body = -9.0;
        for (float n = -1.0; n < 2.0; n++) {
          float own = 1.0 - abs(n) * (0.34 + 0.16 * sin(clock * (1.3 + n * 0.4) + n * 2.0));
          float up = clamp(y / own, 0.0, 1.3);
          float wide = (0.25 + heat * 0.06) * pow(max(0.0, 1.0 - up), 0.72) * (0.62 + 0.38 * smoothstep(-0.15, 0.3, up)) * (1.0 - abs(n) * 0.25) + 0.035;
          float one = 1.0 - abs(x - n * (0.13 + 0.05 * up)) / wide + (tongue - 0.5) * (0.9 + up * 1.3) - up * 0.22 - smoothstep(0.8, 1.02, up) * 6.0;
          body = max(body, one) + 0.12 * smoothstep(0.35, 0.0, abs(body - one));
        }
        body -= smoothstep(0.03, -0.12, y) * 1.3;
        float soft = (tooth - 0.5) * 0.34;
        float f = body + soft;
        vec3 flame = c; 
        flame = mix(flame, vec3(0.78, 0.13, 0.08), smoothstep(0.02, 0.1, f));
        flame = mix(flame, vec3(0.96, 0.34, 0.1), smoothstep(0.22, 0.34, f));
        flame = mix(flame, vec3(1.0, 0.62, 0.16), smoothstep(0.48, 0.62, f - y * 0.25));
        flame = mix(flame, vec3(1.0, 0.87, 0.5), smoothstep(0.78, 0.95, f - y * 0.5));
        flame = mix(flame, vec3(1.0, 0.97, 0.84), smoothstep(1.06, 1.24, f - y * 0.7 + heat * 0.12));
        c = mix(flame, c, smoothstep(1.1, 1.5, y));
      }
      // A lenha, com a brasa nas rachaduras.
      for (float n = 0.0; n < 5.0; n++) {
        float a = (n - 2.0) * 0.52 + 0.14 * sin(n * 4.0);
        vec2 foot = vec2(sin(a) * 0.35, -0.16 + 0.05 * abs(n - 2.0)), head = vec2(-sin(a) * 0.12, 0.1 - 0.02 * abs(n - 2.0));
        float d = capsule(p, foot, head, 0.04);
        if (d > 0.0) continue;
        vec2 dir = normalize(head - foot); float along = dot(p - foot, dir), across = dot(p - foot, vec2(dir.y, -dir.x));
        float grain = noise(vec2(along * 14.0 + n * 9.0, across * 90.0));
        float ember = smoothstep(0.52, 0.75, noise(vec2(along * 20.0 + n * 5.0, across * 44.0 + clock * 0.2))) * (0.4 + warm) * smoothstep(-0.05, 0.16, along);
        vec3 wood = mix(vec3(0.1, 0.05, 0.04), vec3(0.48, 0.24, 0.14), grain * (0.35 + warm * 0.4));
        c = chalk(vec3(0.06, 0.03, 0.03), mix(wood, vec3(1.0, 0.42, 0.12), clamp(ember, 0.0, 1.0)), 0.5 + grain * 0.3 + ember, tooth);
      }
      // O clarão no ar.
      c += vec3(1.0, 0.42, 0.14) * warm * 0.2 * exp(-length((p - vec2(0.0, 0.35)) * vec2(1.0, 0.8)) * 1.5) * (0.6 + tooth * 0.7);
      // Fagulhas: cada coluna solta a sua, e um sopro solta muitas.
      for (float n = 0.0; n < 16.0; n++) {
        float own = hash(vec2(n, 3.0)), life = fract(clock * (0.14 + own * 0.16) + own * 7.0);
        if (own > 0.3 + heat * 0.35 + flare) continue;
        float round = floor(clock * (0.14 + own * 0.16) + own * 7.0);
        vec2 where = vec2((hash(vec2(n, round)) - 0.5) * (0.24 + life * 0.75) + 0.1 * sin(life * 9.0 + n) + lean * life * 0.9, 0.1 + life * (1.2 + own * 0.8 + flare));
        float d = length((p - where) * vec2(1.0, 0.7));
        c = chalk(c, mix(vec3(1.0, 0.8, 0.4), vec3(0.95, 0.3, 0.1), life), smoothstep(0.017 * (1.0 - life * 0.5), 0.002, d) * (1.0 - life), tooth * 0.6);
      }
    }
    for (int i = 0; i < ${RING}; i++) {
      if (float(i) >= count) break;
      vec4 s = sparks[i];
      bool behind = tails[i].z > 0.5;
      if ((pass == 0) != behind || s.z <= 0.0) continue;
      vec2 d = (px - s.xy) / s.z;
      float far = length(d);
      if (far > 7.0) continue;
      // O halo em voltas de giz, e o miolo em forma de gota, puxada para onde ela vinha.
      float ring = 0.5 + 0.5 * sin(atan(d.y, d.x) * 3.0 + far * 2.6 - clock * 1.2 + float(i));
      float halo = exp(-far * (0.8 - s.w * 0.3)) * (0.66 + s.w * 0.7) * (0.7 + 0.3 * ring);
      c = chalk(c, hues[i], halo, tooth * (0.9 - s.w * 0.2));
      c += hues[i] * halo * 0.3;
      vec2 pull = tails[i].xy;
      float along = clamp(dot(d, pull) / max(0.001, dot(pull, pull)), 0.0, 1.0);
      float drop = length(d - pull * along) - mix(0.95 + s.w * 0.35, 0.08, pow(along, 0.7));
      float tip = length(vec2(d.x * (1.05 + max(0.0, d.y) * 0.75), d.y > 0.0 ? d.y * 0.52 : d.y)) - 0.92;
      float core = min(drop, tip) + (tooth - 0.5) * 0.3;
      c = mix(c, mix(hues[i], vec3(1.0), 0.28), smoothstep(0.16, -0.06, core));
      c = mix(c, vec3(1.0, 0.98, 0.9), smoothstep(0.1, -0.3, core + 0.48 - s.w * 0.25));
    }
  }
  c *= 0.93 + 0.14 * tooth;
  c *= 1.0 - 0.3 * smoothstep(0.55, 1.15, length((at - vec2(0.5, 0.5)) * vec2(0.9, 1.0)) * 1.25);
  colour = vec4(c, 1.0);
}`;

export type Paint = { night: string; dusk: string; earth: string; leaf: string; chalk: string };
/** As cores das faíscas: tiradas do número delas, que o serviço sorteia sem repetir a cor na roda. */
const HUES = ["#ffe06a", "#ff8a84", "#86d0ff", "#c29cff", "#8ff0a8", "#ff94cc", "#74e6dc", "#f3ecdd", "#cdef7c", "#9fb2ff"] as const;
export const hueOf = (id: number) => HUES[id % HUES.length];
export type Ember = { id: number; turn: number; far: number; mine: boolean };
export type Scene = { sparks: readonly Ember[]; heat: number };
type Body = { x: number; y: number; vx: number; vy: number; size: number; glow: number; grown: number; gone: boolean; turn: number; far: number };
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));

export function mountFire(host: HTMLElement, { paint, still, foot, head, step }: { paint: Paint; still: boolean; foot(): number; /** Onde o cabeçalho acaba. */ head(): number; step(seconds: number, now: number): Scene }) {
  const [back, front] = [document.createElement("canvas"), document.createElement("canvas")];
  for (const canvas of [back, front]) {
    Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
    canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
  }
  const sheet = createSheet(back, FRAGMENT);
  const { gl } = sheet;
  const program = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram;
  const slots = { sparks: gl.getUniformLocation(program, "sparks"), hues: gl.getUniformLocation(program, "hues"), tails: gl.getUniformLocation(program, "tails") };
  const c = front.getContext("2d")!;
  const bodies = new Map<number, Body>();
  const deeds: { kind: Kind; id: number; note: number; at: number; from: { x: number; y: number } }[] = [];
  let [width, height, dense, share] = [0, 0, 1, 1];
  let colours = paint;
  let heat = 0.7;
  let [flare, lean] = [0, 0];
  let clock = 0;
  const resize = () => {
    dense = Math.min(2, devicePixelRatio || 1);
    const fine = Math.min(dense, 1.4) * share * grain();
    sheet.size(Math.round(width * fine), Math.round(height * fine));
    front.width = Math.round(width * dense);
    front.height = Math.round(height * dense);
  };
  const place = () => {
    const low = Math.min(height * 0.5, foot());
    const unit = Math.min(width * 0.52, (height - low) * 0.34, 330);
    return { unit, x: width / 2, y: height - low - unit * 0.62 };
  };
  /** Onde uma faísca fica: uma roda deitada, com quem está atrás mais longe e menor. */
  const seat = (turn: number, far: number) => {
    const { unit, x, y } = place();
    const angle = (turn / 180) * Math.PI;
    const reach = 0.46 + (far / 100) * 0.52;
    const deep = Math.sin(angle);
    const wide = Math.min(unit * 1.7, width * 0.47);
    const aside = Math.cos(angle) * reach * wide;
    // Atrás do fogo ninguém some: a faísca passa por trás dele e fica de um lado ou do outro.
    const least = deep < 0 ? unit * 0.5 * Math.min(1, -deep * 1.6) : 0;
    return { x: x + (Math.abs(aside) < least ? (aside < 0 ? -least : least) : aside), ground: y + unit * (0.12 + deep * reach * 0.52), size: unit * 0.078 * (1 + deep * 0.22), deep };
  };

  /** As dez estrelas grandes: cada uma é uma nota, da mais grave à mais aguda. */
  const starAt = (note: number) => {
    const { unit, y } = place();
    const [top, low] = [Math.min(height * 0.2, head()), y - unit * 1.35];
    const wave = 0.5 + 0.5 * Math.sin(note * 1.9 + 0.6);
    const side = Math.max(22, width * 0.5 - Math.max(unit * 2.3, width * 0.36));
    return { x: side + ((width - side * 2) * note) / (NOTES - 1), y: top + Math.max(24, Math.min(low - top, height * 0.26)) * wave };
  };
  const star = (x: number, y: number, size: number, colour: string, alpha: number) => {
    c.globalAlpha = clamp(alpha);
    c.fillStyle = colour;
    c.beginPath();
    for (let at = 0; at < 8; at++) {
      const [angle, reach] = [(at / 8) * Math.PI * 2 + 0.12, at % 2 ? size * 0.26 : size];
      c.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    }
    c.fill();
    c.globalAlpha = 1;
  };
  const drawStars = (now: number) => {
    for (let note = 0; note < NOTES; note++) {
      const { x, y } = starAt(note);
      const played = deeds.findLast((deed) => deed.kind === "note" && deed.note === note);
      const lit = played ? clamp(1 - (now - played.at) / 1.4) : 0;
      star(x, y, 7 + lit * 9, colours.chalk, 0.62 + (still ? 0 : 0.2 * Math.sin(now * 1.1 + note * 2)) + lit);
      if (played && lit) {
        star(x, y, 5 + lit * 7, hueOf(played.id), 1);
        ring(x, y, 12 + (1 - lit) * 22, hueOf(played.id), lit, 2.5);
      }
    }
  };

  const ring = (x: number, y: number, r: number, colour: string, alpha: number, wide = 2) => {
    c.globalAlpha = clamp(alpha);
    c.strokeStyle = colour;
    c.lineWidth = wide;
    // Traço de giz: duas voltas que não se fecham direito.
    for (const [from, out] of [[0.3, 0], [2.1, 1.2]]) {
      c.beginPath();
      c.ellipse(x, y, r + out, (r + out) * 0.94, 0.2, from, from + 5.6);
      c.stroke();
    }
    c.globalAlpha = 1;
  };
  const drawDeeds = (now: number) => {
    const { unit, x: hx, y: hy } = place();
    for (const deed of deeds) {
      const age = now - deed.at;
      const body = bodies.get(deed.id);
      const [x, y] = body ? [body.x, body.y] : [deed.from.x, deed.from.y];
      const hue = hueOf(deed.id);
      if (deed.kind === "note" && age < 0.7) {
        // Um risco de giz sai da faísca e acende a estrela.
        const to = starAt(deed.note);
        const part = 1 - (1 - clamp(age / 0.22)) ** 2;
        c.globalAlpha = clamp(0.9 - age * 1.3);
        c.strokeStyle = hue;
        c.lineWidth = 2;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(x + (to.x - x) * clamp(age * 2), y + (to.y - y) * clamp(age * 2));
        c.lineTo(x + (to.x - x) * part, y + (to.y - y) * part);
        c.stroke();
        c.globalAlpha = 1;
      }
      if (deed.kind === "glow" && age < 1.3) for (const late of [0, 0.22]) if (age > late) ring(x, y, unit * 0.08 + (age - late) * unit * 0.42, hue, 0.8 - (age - late) / 1.1, 2.5);
      if (deed.kind === "log" && age < 0.62) {
        const part = age / 0.62;
        c.save();
        c.translate(deed.from.x + (hx - deed.from.x) * part, deed.from.y + (hy - deed.from.y) * part - Math.sin(part * Math.PI) * unit * 0.55);
        c.rotate(part * 5 + deed.from.x);
        c.lineCap = "round";
        for (const [wide, colour] of [[unit * 0.085, "#2a1510"], [unit * 0.06, "#8a4a2a"], [unit * 0.012, "#d99a5e"]] as const) {
          c.lineWidth = wide;
          c.strokeStyle = colour;
          c.beginPath();
          c.moveTo(-unit * 0.13, 0);
          c.lineTo(unit * 0.13, 0);
          c.stroke();
        }
        c.restore();
      }
      if (deed.kind === "blow" && age < 0.9) {
        // O sopro: três riscos de ar que vão da faísca à brasa.
        const part = clamp(age / 0.55);
        c.strokeStyle = colours.chalk;
        c.lineCap = "round";
        for (const aside of [-1, 0, 1]) {
          const [dx, dy] = [hx - deed.from.x, hy - deed.from.y];
          const long = Math.hypot(dx, dy) || 1;
          const [nx, ny] = [(-dy / long) * aside * unit * 0.07, (dx / long) * aside * unit * 0.07];
          const at = (along: number) => [deed.from.x + dx * along + nx * (1 - along * 0.4), deed.from.y + dy * along + ny * (1 - along * 0.4)] as const;
          c.globalAlpha = clamp(0.75 - age * 0.8);
          c.lineWidth = 2.5;
          c.beginPath();
          c.moveTo(...at(clamp(part - 0.35) * 0.8 + 0.1));
          c.quadraticCurveTo(...at(part * 0.5 + 0.1 + aside * 0.03), ...at(part * 0.8 + 0.1));
          c.stroke();
        }
        c.globalAlpha = 1;
      }
    }
    for (let at = deeds.length - 1; at >= 0; at--) if (now - deeds[at].at > 1.7) deeds.splice(at, 1);
  };

  const unsize = onSize(host, (w, h) => {
    [width, height] = [w, h];
    resize();
    bodies.clear();
  });
  const loop = createLoop({
    levels: 3,
    heavy: true,
    onLevel(level) {
      share = [1, 0.72, 0.5][level] ?? 0.5;
      resize();
    },
    step(seconds, ms) {
      const now = ms / 1000;
      clock = now;
      if (!width) return;
      const scene = step(seconds, now);
      heat += (scene.heat - heat) * Math.min(1, seconds * 1.6);
      flare *= Math.exp(-seconds * 1.5);
      lean *= Math.exp(-seconds * 1.9);
      const here = new Set(scene.sparks.map(({ id }) => id));
      for (const { id, turn, far } of scene.sparks) {
        const to = seat(turn, far);
        const body = bodies.get(id) ?? { x: to.x + (to.x - width / 2) * 0.9, y: to.ground - height * 0.3, vx: 0, vy: 0, size: to.size, glow: 0.6, grown: 0, gone: false, turn, far };
        Object.assign(body, { turn, far, gone: false });
        if (!bodies.has(id)) bodies.set(id, body);
      }
      const { unit, x: hx, y: hy } = place();
      for (const [id, body] of bodies) {
        if (!here.has(id)) body.gone = true;
        body.grown += ((body.gone ? 0 : 1) - body.grown) * Math.min(1, seconds * (body.gone ? 2.2 : 3));
        if (body.gone && body.grown < 0.02) {
          bodies.delete(id);
          continue;
        }
        const to = seat(body.turn, body.far);
        const float = still ? 0 : Math.sin(now * 1.3 + id) * unit * 0.022;
        // Uma mola macia: a faísca flutua até o lugar, em vez de pular.
        const [tx, ty] = [to.x + (still ? 0 : Math.sin(now * 0.9 + id * 1.7) * unit * 0.018), to.ground - unit * 0.13 + float - (body.gone ? unit * 0.9 : 0)];
        body.vx += ((tx - body.x) * 26 - body.vx * 8.5) * seconds;
        body.vy += ((ty - body.y) * 26 - body.vy * 8.5) * seconds;
        body.x += body.vx * seconds;
        body.y += body.vy * seconds;
        body.size = to.size;
        body.glow *= Math.exp(-seconds * 1.5);
      }
      const list = [...bodies].slice(0, RING).toSorted((a, b) => a[1].y - b[1].y);
      const [places, hues, tails] = [new Float32Array(RING * 4), new Float32Array(RING * 3), new Float32Array(RING * 4)];
      const fine = back.width / width;
      list.forEach(([id, body], at) => {
        places.set([body.x * fine, (height - body.y) * fine, body.size * body.grown * fine, clamp(body.glow, 0, 1.2)], at * 4);
        hues.set(rgbOf(hueOf(id)), at * 3);
        const pull = Math.min(2.6, Math.hypot(body.vx, body.vy) / 130) / (Math.hypot(body.vx, body.vy) || 1);
        const to = seat(body.turn, body.far);
        tails.set([-body.vx * pull, body.vy * pull, to.deep < 0 ? 1 : 0, (height - to.ground) * fine], at * 4);
      });
      sheet.set({ size: [back.width, back.height], hearth: [hx * fine, (height - hy) * fine], unit: unit * fine, time: now % 900, heat, flare: clamp(flare), still: Number(still), lean, count: list.length, night: rgbOf(colours.night), dusk: rgbOf(colours.dusk), earth: rgbOf(colours.earth), leaf: rgbOf(colours.leaf) });
      gl.uniform4fv(slots.sparks, places);
      gl.uniform3fv(slots.hues, hues);
      gl.uniform4fv(slots.tails, tails);
      sheet.draw();
      c.setTransform(dense, 0, 0, dense, 0, 0);
      c.clearRect(0, 0, width, height);
      // A minha é a que tem um risco de giz no chão.
      const mine = scene.sparks.find(({ mine }) => mine);
      const body = mine && bodies.get(mine.id);
      if (body) {
        const to = seat(body.turn, body.far);
        c.globalAlpha = 0.75 * body.grown;
        c.strokeStyle = colours.chalk;
        c.lineWidth = 2;
        c.setLineDash([7, 5]);
        c.beginPath();
        c.ellipse(body.x, to.ground, body.size * 1.9, body.size * 0.75, 0, 0, 7);
        c.stroke();
        c.setLineDash([]);
        c.globalAlpha = 1;
      }
      drawStars(now);
      drawDeeds(now);
    },
  });
  return {
    paint: (next: Paint) => void (colours = next),
    deed(kind: Kind, id: number, note: number) {
      const body = bodies.get(id);
      const { x, y } = place();
      const from = body ? { x: body.x, y: body.y } : { x, y };
      deeds.push({ kind, id, note, at: clock, from });
      if (body) body.glow = Math.max(body.glow, kind === "glow" ? 1.2 : 0.5);
      if (kind === "blow") {
        flare = Math.min(1, flare + 0.6);
        lean = clamp(lean + Math.sign(x - from.x) * 0.5, -0.8, 0.8);
      }
      if (kind === "log") setTimeout(() => void (flare = 1), 620);
    },
    sideOf: (id: number) => clamp(((bodies.get(id)?.x ?? width / 2) / width) * 2 - 1, -1, 1),
    /** O que há debaixo do dedo. */
    at(x: number, y: number, me: number): "me" | "fire" | "ground" | "sky" {
      const { unit, x: hx, y: hy } = place();
      const body = bodies.get(me);
      if (body && Math.hypot(x - body.x, y - body.y) < Math.max(30, body.size * 2.4)) return "me";
      if (Math.abs(x - hx) < unit * 0.36 && y < hy + unit * 0.2 && y > hy - unit * 1.05) return "fire";
      return y > hy - unit * 0.56 ? "ground" : "sky";
    },
    /** A estrela mais perto do dedo. */
    noteAt: (x: number) => Array.from({ length: NOTES }, (_, note) => note).toSorted((a, b) => Math.abs(starAt(a).x - x) - Math.abs(starAt(b).x - x))[0],
    /** Um ponto da tela como lugar na roda. */
    seatAt(x: number, y: number) {
      const { unit, x: hx, y: hy } = place();
      const wide = Math.min(unit * 1.7, width * 0.47);
      const [dx, dy] = [(x - hx) / wide, (y + unit * 0.13 - hy - unit * 0.12) / (unit * 0.52)];
      return { turn: (Math.atan2(dy, dx) / Math.PI) * 180, far: ((Math.hypot(dx, dy) - 0.46) / 0.52) * 100 };
    },
    stop() {
      loop.stop();
      unsize();
      sheet.stop();
      back.remove();
      front.remove();
    },
  };
}
export type FireView = ReturnType<typeof mountFire>;
