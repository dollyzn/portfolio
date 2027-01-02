import { createLoop, onSize } from "../loop";
import { drawRoom, type Tone } from "./room";
import { LIFE, seenFrom, type Finger, type Spot } from "./share";

/** Cada pedaço de traço é um retângulo que envolve a linha entre dois pontos. Ele guarda quando nasceu, e some sozinho. */
const MARK_VERTEX = `#version 300 es
in vec2 corner; in vec4 line; in vec3 born; out vec2 p; flat out vec4 ends; flat out vec3 mark;
uniform float aspect; uniform float now; uniform float flip;
void main() {
  vec4 l = line; if (flip > 0.5 && born.y > 0.5) l.xz = 1.0 - l.xz;
  l *= vec4(aspect, 1.0, aspect, 1.0);
  float age = now - born.x; float left = clamp(1.0 - age / ${LIFE.toFixed(1)}, 0.0, 1.0);
  float wide = born.z * 1.7; vec2 way = l.zw - l.xy; float far = length(way); vec2 along = far > 1e-5 ? way / far : vec2(1.0, 0.0); vec2 across = vec2(-along.y, along.x);
  vec2 at = mix(l.xy, l.zw, corner.x * 0.5 + 0.5) + along * corner.x * wide + across * corner.y * wide;
  p = at; ends = l; mark = vec3(left, born.y, born.z);
  gl_Position = left <= 0.0 ? vec4(2.0, 2.0, 0.0, 1.0) : vec4(at / vec2(aspect, 1.0) * 2.0 - 1.0, 0.0, 1.0);
}`;
const MARK_FRAGMENT = `#version 300 es
precision highp float; in vec2 p; flat in vec4 ends; flat in vec3 mark; out vec4 colour;
void main() {
  vec2 a = p - ends.xy, b = ends.zw - ends.xy; float part = clamp(dot(a, b) / max(1e-9, dot(b, b)), 0.0, 1.0);
  float far = length(a - b * part) / mark.z; float cover = smoothstep(1.5, 0.55, far) * mark.x;
  colour = mark.y > 0.5 ? vec4(0.0, cover, 0.0, 1.0) : vec4(cover, 0.0, 0.0, 1.0);
}`;
const VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner * vec2(0.5, -0.5) + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float; in vec2 at; out vec4 colour;
uniform sampler2D sharp; uniform sampler2D soft; uniform sampler2D marks;
uniform vec2 size; uniform vec4 box; uniform float aspect; uniform float time;
uniform vec3 wall; uniform vec3 frame; uniform vec3 mist; uniform vec3 skin; uniform vec3 mineRim; uniform vec3 theirRim;
uniform vec4 hand; uniform float side; uniform vec3 mine; uniform vec4 warm;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
/** Um osso com carne em volta: a distância até ele, e o quanto ele está longe do vidro. */
vec2 bone(vec2 p, vec2 a, vec2 b, float ra, float rb, float za, float zb) {
  vec2 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return vec2(length(q - d * h) - mix(ra, rb, h), mix(za, zb, h));
}
vec2 join(vec2 a, vec2 b, float k) { float h = clamp(0.5 + 0.5 * (b.x - a.x) / k, 0.0, 1.0); return vec2(mix(b.x, a.x, h) - k * h * (1.0 - h), mix(b.y, a.y, h)); }
vec2 handAt(vec2 p) {
  vec2 d = bone(p, vec2(0.0, 0.012), vec2(0.006, 0.095), 0.0165, 0.019, 0.0, 0.22);
  d = join(d, bone(p, vec2(0.006, 0.095), vec2(0.012, 0.19), 0.019, 0.024, 0.22, 0.45), 0.012);
  vec2 palm = bone(p, vec2(0.03, 0.225), vec2(0.066, 0.29), 0.05, 0.056, 0.5, 0.62);
  d = join(d, palm, 0.03);
  d = join(d, bone(p, vec2(0.052, 0.15), vec2(0.046, 0.2), 0.02, 0.022, 0.42, 0.5), 0.01);
  d = join(d, bone(p, vec2(0.087, 0.165), vec2(0.078, 0.215), 0.019, 0.022, 0.46, 0.55), 0.01);
  d = join(d, bone(p, vec2(0.117, 0.19), vec2(0.103, 0.24), 0.016, 0.02, 0.5, 0.6), 0.01);
  d = join(d, bone(p, vec2(-0.044, 0.165), vec2(-0.012, 0.255), 0.018, 0.024, 0.4, 0.55), 0.02);
  return join(d, bone(p, vec2(0.066, 0.31), vec2(0.15, 0.95), 0.045, 0.085, 0.65, 1.0), 0.05);
}
void main() {
  vec2 px = at * size; vec2 g = (px - box.xy) / box.zw; vec2 e = abs(px - box.xy - box.zw * 0.5) - box.zw * 0.5;
  float out_ = length(max(e, 0.0)) + min(0.0, max(e.x, e.y)); float border = max(9.0, min(size.x, size.y) * 0.022);
  // A minha parede e a moldura, com a sombra dela.
  vec3 mineWall = wall * (1.0 - 0.14 * smoothstep(border * 4.5, border, out_ + (at.y - 0.5) * border * 2.0));
  vec3 wood = frame * (e.x > e.y ? 0.94 : (px.y < box.y ? 1.0 : 0.88));
  vec3 around = mix(wood, mineWall, smoothstep(border - 0.6, border + 0.6, out_));
  if (out_ > 1.0) { colour = vec4(around, 1.0); return; }
  vec2 p = vec2(g.x * aspect, g.y);
  vec2 cell = 1.5 / vec2(textureSize(marks, 0));
  vec2 m = texture(marks, g).rg;
  vec2 gx = texture(marks, g + vec2(cell.x, 0.0)).rg - texture(marks, g - vec2(cell.x, 0.0)).rg, gy = texture(marks, g + vec2(0.0, cell.y)).rg - texture(marks, g - vec2(0.0, cell.y)).rg;
  // O vapor volta em gotinhas: primeiro umas poucas, depois a beirada fecha.
  float speck = grain(p * 420.0) * 0.5 + grain(p * 120.0) * 0.32 + hash(floor(p * 380.0)) * 0.18;
  float far = distance(p, warm.xy * vec2(aspect, 1.0)); float hot = warm.z * smoothstep(0.03 + 0.2 * warm.z, 0.02, far);
  vec2 open = smoothstep(speck * 0.42, speck * 0.42 + 0.2, m); float clear = max(max(open.x, open.y), smoothstep(speck * 0.5, speck * 0.5 + 0.35, hot * 1.6));
  float fog = 1.0 - clear;
  vec2 slope = vec2(gx.x + gx.y, gy.x + gy.y); vec2 bend = slope * 0.012;
  vec3 room = texture(sharp, g + bend).rgb;
  vec3 milk = vec3(0.0); vec2 w = 0.9 / vec2(textureSize(soft, 0));
  for (int i = 0; i < 9; i++) milk += texture(soft, g + (vec2(float(i % 3), float(i / 3)) - 1.0) * w).rgb / 9.0;
  // A mão do outro: nítida na ponta do dedo, e mais borrada quanto mais longe do vidro.
  float lift = 1.0 - hand.z; vec2 h = (p - vec2(hand.x * aspect, hand.y)); h.x *= side; h /= 1.15;
  vec2 d = handAt(h); float deep = clamp(d.y + lift * 0.3, 0.0, 1.0);
  float crisp = 0.002 + deep * 0.022 + lift * 0.01, dull = crisp + 0.014 + deep * 0.05;
  float clean = smoothstep(crisp, -crisp, d.x) * hand.w, veiled = smoothstep(dull, -dull * 0.6, d.x) * hand.w * (0.9 - deep * 0.42);
  float lit = clamp(0.84 + (-d.x) * 5.0 - deep * 0.2, 0.5, 1.12);
  vec3 flesh = skin * lit;
  float tip = smoothstep(0.019, 0.011, length((h - vec2(0.0, 0.014)) * vec2(1.0, 0.8))) * hand.z * hand.w;
  flesh = mix(flesh, skin * 0.5 + 0.56, tip * 0.75);
  room = mix(room, flesh, clean);
  vec3 cloud = mix(milk, mist, 0.66) + (speck - 0.5) * 0.05;
  cloud = mix(cloud, skin * 0.72 + mist * 0.06, veiled * 0.72); cloud = mix(cloud, skin * 0.45 + 0.52, tip * 0.85);
  // A água empurrada pela ponta do dedo fica na beirada, na cor de quem desenhou.
  vec2 rim = vec2(length(vec2(gx.x, gy.x)), length(vec2(gx.y, gy.y))); rim = smoothstep(0.05, 0.4, rim) * (1.0 - open * 0.55);
  vec3 seen = mix(room, cloud, fog);
  seen = mix(seen, mineRim, rim.x * 0.5); seen = mix(seen, theirRim, rim.y * 0.5);
  seen += clamp(dot(normalize(slope + 1e-5), vec2(-0.5, -0.86)), -1.0, 1.0) * max(rim.x, rim.y) * 0.1;
  // O meu dedo encostado: só uma roda fina, para quem usa mouse ou teclado.
  float mineFar = distance(p, mine.xy * vec2(aspect, 1.0)); seen = mix(seen, mineRim, smoothstep(0.0035, 0.001, abs(mineFar - mix(0.03, 0.021, mine.z))) * 0.9 * step(0.001, mine.z + step(-0.5, mine.x)));
  // O calor: amarelo no meio, laranja em volta, e ondas que batem devagar.
  float halo = exp(-far * far / (0.004 + 0.05 * warm.z)); float beat = 0.5 + 0.5 * sin(time * 5.0);
  seen += (vec3(1.0, 0.55, 0.16) * halo * 0.75 + vec3(1.0, 0.86, 0.5) * exp(-far * far / 0.0012) * (0.7 + 0.3 * beat)) * warm.z;
  float wave = fract(time * 0.55); seen += vec3(1.0, 0.72, 0.3) * smoothstep(0.012, 0.0, abs(far - wave * 0.34)) * (1.0 - wave) * 0.5 * warm.z * warm.w;
  seen *= 1.0 - 0.3 * smoothstep(-22.0, 0.0, out_) * mix(1.0, 0.55, smoothstep(0.15, 0.85, g.y));
  colour = vec4(mix(seen, around, smoothstep(-1.0, 1.0, out_)), 1.0);
}`;

/** A largura do dedo, em alturas do vidro. */
const WIDE = 0.019;
/** Pedaços de traço que cabem ao mesmo tempo: bem mais do que duas pessoas riscam antes de o vidro embaçar. */
const MOST = 6000;
const EACH = 7;
const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

type Options = { tone: Tone; still: boolean; /** O espaço livre, em pixels. */ space(): { top: number; bottom: number }; onFrame(seconds: number): { mine: Finger; theirs: Finger; warm: Spot; heat: number } };

export function mountPane(host: HTMLElement, { tone: first, still, space, onFrame }: Options) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) throw new Error("webgl2");
  const build = (vertex: string, fragment: string) => {
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    const places = new Map<string, WebGLUniformLocation | null>();
    return { program, at: (name: string) => places.get(name) ?? places.set(name, gl.getUniformLocation(program, name)).get(name)! };
  };
  const [marker, main] = [build(MARK_VERTEX, MARK_FRAGMENT), build(VERTEX, FRAGMENT)];
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const data = new Float32Array(MOST * EACH).fill(-1e6);
  const buffer = gl.createBuffer();
  const [strokes, whole] = [gl.createVertexArray(), gl.createVertexArray()];
  const attach = (program: WebGLProgram) => {
    const at = gl.getAttribLocation(program, "corner");
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  };
  gl.bindVertexArray(whole);
  attach(main.program);
  gl.bindVertexArray(strokes);
  attach(marker.program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  for (const [name, size, from] of [["line", 4, 0], ["born", 3, 4]] as const) {
    const at = gl.getAttribLocation(marker.program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, EACH * 4, from * 4);
    gl.vertexAttribDivisor(at, 1);
  }
  const [sharp, soft, marks] = [0, 1, 2].map((at) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + at);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    return texture;
  });
  const target = gl.createFramebuffer();
  const [clean, small] = [document.createElement("canvas"), document.createElement("canvas")];
  let tone = first;
  let [width, height] = [1, 1];
  let box = { x: 0, y: 0, width: 1, height: 1 };
  let aspect = 1;
  let wanted: number | null = null;
  let mirrored = true;
  let level = 0;
  let clock = 0;
  let checked = -1;
  let known = "";
  let sheet = { width: 2, height: 2 };
  let next = 0;
  let used = 0;
  /** O que ainda não foi para a placa de vídeo. */
  let fresh: number[] = [];
  const shown = { x: 0.5, y: 1.2, down: 0, near: 0 };

  const settle = () => {
    const { top, bottom } = space();
    const edge = Math.max(18, Math.min(width, height) * 0.05);
    const [wide, tall] = [Math.max(80, width - edge * 2), Math.max(120, bottom - top)];
    aspect = wanted ?? Math.min(1.9, Math.max(0.52, wide / tall));
    const size = Math.min(wide / aspect, tall);
    box = { width: size * aspect, height: size, x: (width - size * aspect) / 2, y: top + (tall - size) / 2 };
    host.dataset.middle = `${Math.round(box.x + box.width / 2)} ${Math.round(box.y + box.height / 2)}`;
    const sharpness = canvas.width / width;
    const fine = Math.min(1, 900 / (size * sharpness));
    sheet = { width: Math.max(2, Math.round(size * aspect * sharpness * fine)), height: Math.max(2, Math.round(size * sharpness * fine)) };
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, marks);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sheet.width, sheet.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [clean.width, clean.height] = [Math.round(900 * Math.min(1, aspect)), Math.round(900 / Math.max(1, aspect))];
    drawRoom(clean, tone, aspect);
    [small.width, small.height] = [Math.max(6, Math.round(18 * aspect)), 18];
    const c = small.getContext("2d")!;
    c.imageSmoothingQuality = "high";
    c.drawImage(clean, 0, 0, small.width, small.height);
    [[gl.TEXTURE0, sharp, clean], [gl.TEXTURE1, soft, small]].forEach(([unit, texture, source]) => {
      gl.activeTexture(unit as number);
      gl.bindTexture(gl.TEXTURE_2D, texture as WebGLTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source as HTMLCanvasElement);
    });
  };
  const resize = () => {
    const most = matchMedia("(pointer: coarse)").matches ? 1000 : 1600;
    const scale = Math.min(Math.min(2, devicePixelRatio), most / Math.max(width, height)) * [1, 0.72, 0.5][level];
    [canvas.width, canvas.height] = [Math.round(width * scale), Math.round(height * scale)];
    settle();
  };
  const unsize = onSize(host, (wide, tall) => {
    [width, height] = [wide, tall];
    resize();
  });

  const loop = createLoop({
    levels: 3,
    onLevel(now) {
      level = now;
      resize();
    },
    step(seconds) {
      clock += seconds;
      if (clock - checked > 0.3) {
        checked = clock;
        const { top, bottom } = space();
        const key = `${Math.round(top)} ${Math.round(bottom)}`;
        if (key !== known) settle();
        known = key;
      }
      const { mine, theirs, warm, heat } = onFrame(seconds);
      if (fresh.length) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        for (let at = 0; at < fresh.length; at += EACH) {
          gl.bufferSubData(gl.ARRAY_BUFFER, next * EACH * 4, new Float32Array(fresh.slice(at, at + EACH)));
          next = (next + 1) % MOST;
          used = Math.min(MOST, used + 1);
        }
        fresh = [];
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, marks, 0);
      gl.viewport(0, 0, sheet.width, sheet.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (used) {
        gl.useProgram(marker.program);
        gl.uniform1f(marker.at("aspect"), aspect);
        gl.uniform1f(marker.at("now"), clock);
        gl.uniform1f(marker.at("flip"), mirrored ? 1 : 0);
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.MAX);
        gl.bindVertexArray(strokes);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, used);
        gl.disable(gl.BLEND);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);

      const ease = (from: number, to: number, pace: number) => from + (to - from) * (1 - Math.exp(-seconds * pace));
      const spot = seenFrom(theirs, mirrored);
      // Quando a mão chega, ela vem de baixo, e não do lugar em que estava antes.
      if (shown.near < 0.02) [shown.x, shown.y] = [spot.x, Math.max(spot.y, 0.9)];
      shown.x = ease(shown.x, spot.x, 26);
      shown.y = ease(shown.y, theirs.near || theirs.down ? spot.y : 1.15, theirs.near || theirs.down ? 26 : 3);
      shown.down = ease(shown.down, theirs.down ? 1 : 0, 20);
      shown.near = ease(shown.near, theirs.near || theirs.down ? 1 : 0, 6);
      gl.useProgram(main.program);
      for (const [name, unit] of [["sharp", 0], ["soft", 1], ["marks", 2]] as const) gl.uniform1i(main.at(name), unit);
      gl.uniform2f(main.at("size"), width, height);
      gl.uniform4f(main.at("box"), box.x, box.y, box.width, box.height);
      gl.uniform1f(main.at("aspect"), aspect);
      gl.uniform1f(main.at("time"), still ? 0.3 : clock);
      gl.uniform3fv(main.at("wall"), rgb(tone.wall));
      gl.uniform3fv(main.at("frame"), rgb(tone.frame));
      gl.uniform3fv(main.at("mist"), tone.mist);
      gl.uniform3fv(main.at("skin"), tone.hand);
      gl.uniform3fv(main.at("mineRim"), rgb(tone.glow));
      gl.uniform3fv(main.at("theirRim"), tone.hand);
      gl.uniform4f(main.at("hand"), shown.x, shown.y, shown.down, shown.near);
      gl.uniform1f(main.at("side"), mirrored ? 1 : -1);
      gl.uniform3f(main.at("mine"), mine.near || mine.down ? mine.x : -1, mine.y, mine.down ? 1 : 0);
      gl.uniform4f(main.at("warm"), warm.x, warm.y, heat, still ? 0 : 1);
      gl.bindVertexArray(whole);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  });

  return {
    get aspect() {
      return aspect;
    },
    /** O formato combinado com o outro aparelho, ou vazio para o desta tela. */
    shape(next: number | null) {
      if (next === wanted) return;
      wanted = next;
      settle();
    },
    /** O formato que esta tela teria sozinha. */
    own() {
      const { top, bottom } = space();
      const edge = Math.max(18, Math.min(width, height) * 0.05);
      return (width - edge * 2) / Math.max(120, bottom - top);
    },
    mirror: (next: boolean) => void (mirrored = next),
    paint(next: Tone) {
      tone = next;
      settle();
    },
    /** Um pedaço de traço, no vidro de quem riscou. */
    line: (from: Spot, to: Spot, theirs: boolean) => void fresh.push(from.x, from.y, to.x, to.y, clock, theirs ? 1 : 0, WIDE),
    /** Embaça tudo de uma vez. */
    fog() {
      fresh = [];
      used = next = 0;
    },
    /** De um ponto da tela para o vidro. */
    toPane: (x: number, y: number): Spot => ({ x: (x - box.x) / box.width, y: (y - box.y) / box.height }),
    stop() {
      loop.stop();
      unsize();
      for (const texture of [sharp, soft, marks]) gl.deleteTexture(texture);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
export type PaneView = ReturnType<typeof mountPane>;
