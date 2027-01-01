import { createLoop, grain, onSize } from "../loop";
import type { Mould, Scar, Seed, Spot } from "./rhythm";

export type Ink = { paper: string; ink: string; glow: number };

/** A chapa em que as linhas crescem. O desenho final sai dela em qualquer tamanho. */
const PLATE = { width: 384, height: 480 };
/** O arquivo salvo. */
const SHEET = { width: 2048, height: 2560 };
const SCARS = 5;

const VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner * 0.5 + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;
/** O dedo: de -1 a 1 na altura, com o norte para cima. */
const COMMON = `precision highp float;
uniform vec4 scars[${SCARS}];
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float finger(vec2 p) { vec2 q = vec2(p.x / 0.72, p.y / (p.y > 0.0 ? 0.93 : 0.95)); return 1.0 - pow(pow(abs(q.x), 2.3) + pow(abs(q.y), 2.3), 1.0 / 2.3); }
float cut(vec2 p) {
  float whole = 1.0;
  for (int i = 0; i < ${SCARS}; i++) {
    vec4 scar = scars[i];
    if (scar.w <= 0.0) continue;
    vec2 d = p - scar.xy; vec2 way = vec2(cos(scar.z), sin(scar.z));
    float along = clamp(dot(d, way), -scar.w, scar.w);
    float off = length(d - way * along + vec2(-way.y, way.x) * sin(along * 14.0) * 0.012);
    whole = min(whole, smoothstep(0.01, 0.024, off + abs(along / scar.w) * 0.006));
  }
  return whole;
}`;
const GROW = `#version 300 es
${COMMON}
in vec2 at; out vec4 next;
uniform sampler2D plate; uniform vec4 poles[2]; uniform float gap; uniform vec4 seed;
const vec2 SIZE = vec2(${PLATE.width}.0, ${PLATE.height}.0);
float read(vec2 p) { return (texture(plate, p).r * 255.0 - 128.0) / 127.0; }
float turn(vec2 p, vec2 pole) { return atan(p.y - pole.y, p.x - pole.x); }
void main() {
  vec2 p = (at * 2.0 - 1.0) * vec2(SIZE.x / SIZE.y, 1.0);
  float angle = 0.5 * (turn(p, poles[0].xy) + turn(p, poles[1].xy) - turn(p, poles[0].zw) - turn(p, poles[1].zw));
  angle += (noise(p * 3.0 + 4.0) - 0.5) * 0.3;
  vec2 way = vec2(cos(angle), sin(angle));
  vec2 over = vec2(-way.y, way.x);
  float wave = gap * (0.94 + 0.12 * noise(p * 2.0)) * SIZE.y * 0.5;
  float sum = 0.0, weight = 0.0, mean = 0.0;
  // Soma ao longo da linha e procura a onda na direção que a corta.
  for (int j = -6; j <= 6; j++) {
    float s = float(j) / 5.0;
    float bell = exp(-s * s * 1.7);
    float band = bell * (cos(s * 6.28318) - 0.02);
    float line = 0.0;
    for (int k = -2; k <= 2; k++) line += read(at + (over * s * wave + way * float(k) * wave * 0.26) / SIZE) * (k == 0 ? 0.3 : abs(k) == 1 ? 0.22 : 0.13);
    sum += line * band; weight += abs(band); mean += line * bell;
  }
  float value = tanh((sum / weight * 1.0 - mean / weight * 0.12) * 4.4);
  if (seed.w > 0.0) value = mix(value, 1.0, 1.0 - smoothstep(seed.z * 0.5, seed.z, length(p - seed.xy)));
  value *= smoothstep(0.0, 0.03, finger(p)) * cut(p);
  next = vec4((floor(value * 127.0 + 0.5) + 128.0) / 255.0, 0.0, 0.0, 1.0);
}`;
const SHOW = `#version 300 es
${COMMON}
in vec2 at; out vec4 colour;
uniform sampler2D plate; uniform vec2 screen; uniform vec4 frame; uniform vec3 paper; uniform vec3 ink; uniform float glow; uniform float hint; uniform float press;
const vec2 SIZE = vec2(${PLATE.width}.0, ${PLATE.height}.0);
/** Interpolação cúbica: a chapa é pequena e o papel é grande. */
float read(vec2 uv) {
  vec2 q = uv * SIZE - 0.5; vec2 f = fract(q); q -= f;
  vec2 a = f * f, b = a * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * a - b) / 6.0, w1 = (4.0 - 6.0 * a + 3.0 * b) / 6.0, w3 = b / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 s = w0 + w1, t = w2 + w3; vec2 lo = (q - 0.5 + w1 / s) / SIZE + 0.0, hi = (q + 1.5 + w3 / t) / SIZE;
  float v = (texture(plate, lo).r * s.x + texture(plate, vec2(hi.x, lo.y)).r * t.x) * s.y + (texture(plate, vec2(lo.x, hi.y)).r * s.x + texture(plate, hi).r * t.x) * t.y;
  return (v * 255.0 - 128.0) / 127.0;
}
void main() {
  vec2 pixel = at * screen;
  vec2 uv = (pixel - frame.xy) / frame.zw;
  vec2 p = (uv * 2.0 - 1.0) * vec2(SIZE.x / SIZE.y, 1.0);
  float fibre = noise(p * vec2(90.0, 260.0)) * 0.5 + noise(p * vec2(300.0, 120.0) + 9.0) * 0.5;
  vec3 base = paper * (1.0 + (fibre - 0.5) * (glow > 0.5 ? 0.25 : 0.035));
  float edge = finger(p);
  if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
    float value = read(uv);
    float blot = noise(p * 5.0 + 20.0) * 0.6 + noise(p * 17.0) * 0.4;
    // Mais força no meio, menos na borda, como um dedo de verdade no papel.
    float force = smoothstep(-0.02, 0.4, edge) * 0.42 - 0.2 + (blot - 0.5) * 0.4 + press * 0.1;
    float line = max(fwidth(value), 0.05);
    float level = max(0.12, 0.3 - force);
    float mark = smoothstep(level - line, level + line, value) * smoothstep(0.05, 0.12, value);
    float grain = noise(p * 210.0) * 0.6 + noise(p * 90.0 + 3.0) * 0.4;
    mark *= smoothstep(0.1, 0.42, grain + 0.26 + force * 0.8);
    // Poros no meio das linhas.
    vec2 cell = floor(p * 74.0); vec2 inner = fract(p * 74.0) - 0.5 + (vec2(hash(cell + 5.0), hash(cell + 9.0)) - 0.5) * 0.6;
    mark *= 1.0 - step(0.55, hash(cell)) * smoothstep(0.6, 0.9, value) * (1.0 - smoothstep(0.1, 0.2, length(inner))) * 0.75;
    base = mix(base, ink, mark * (glow > 0.5 ? 1.0 : 0.93));
    if (glow > 0.5) base += ink * smoothstep(-0.4, 1.0, value) * step(0.004, abs(value)) * 0.13;
  }
  float line = abs(edge) * frame.w * 0.36;
  float dash = step(0.5, fract(atan(p.y, p.x) * 22.0));
  base = mix(base, ink, (1.0 - smoothstep(0.6, 1.6, line)) * dash * hint);
  colour = vec4(base, 1.0);
}`;

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

type Options = { ink: Ink; still: boolean; /** Onde fica o dedo, em pixels: canto de baixo à esquerda e tamanho. */ frame(width: number, height: number): { x: number; y: number; height: number } };

export function mountPrint(host: HTMLElement, { ink, still, frame }: Options) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) throw new Error("sem WebGL 2");
  host.append(canvas);
  const link = (fragment: string) => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.bindAttribLocation(program, 0, "corner");
    gl.linkProgram(program);
    const places = new Map<string, WebGLUniformLocation | null>();
    return {
      program,
      at(name: string) {
        if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
        return places.get(name)!;
      },
    };
  };
  const grow = link(GROW);
  const show = link(SHOW);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const plates = [0, 1].map(() => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PLATE.width, PLATE.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, target };
  });
  const wipe = () => {
    gl.clearColor(128 / 255, 0, 0, 1);
    for (const { target } of plates) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  };
  wipe();

  let colours = ink;
  let mould: Mould | null = null;
  let goal: Mould | null = null;
  let scars: Scar[] = [];
  let seeds: Seed[] = [];
  /** Passos que ainda faltam. Sem tecla nova, a tinta para de andar. */
  let left = 0;
  let owed = 0;
  let hint = 1;
  let press = 0;
  let level = 0;

  const scarring = () => new Float32Array(Array.from({ length: SCARS }, (_, at) => scars[at]).flatMap((scar) => (scar ? [scar.x, scar.y, scar.angle, scar.long] : [0, 0, 0, 0])));
  const step = () => {
    if (!mould || !goal) return;
    const near = (from: Spot, to: Spot) => {
      from.x += (to.x - from.x) * 0.03;
      from.y += (to.y - from.y) * 0.03;
    };
    // O molde muda devagar enquanto o ritmo se define, e as linhas acompanham.
    for (const at of [0, 1] as const) {
      near(mould.cores[at], goal.cores[at]);
      near(mould.deltas[at], goal.deltas[at]);
    }
    mould.gap += (goal.gap - mould.gap) * 0.03;
    const seed = seeds.shift();
    gl.useProgram(grow.program);
    gl.uniform4fv(grow.at("poles"), [0, 1].flatMap((at) => [mould!.cores[at].x, mould!.cores[at].y, mould!.deltas[at].x, mould!.deltas[at].y]));
    gl.uniform1f(grow.at("gap"), mould.gap * 2);
    gl.uniform4f(grow.at("seed"), seed?.x ?? 0, seed?.y ?? 0, seed?.size ?? 0, seed ? 1 : 0);
    gl.uniform4fv(grow.at("scars"), scarring());
    gl.bindTexture(gl.TEXTURE_2D, plates[0].texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, plates[1].target);
    gl.viewport(0, 0, PLATE.width, PLATE.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    plates.reverse();
  };
  const draw = (width: number, height: number, box: { x: number; y: number; height: number }, clean = false) => {
    gl.useProgram(show.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.bindTexture(gl.TEXTURE_2D, plates[0].texture);
    gl.uniform2f(show.at("screen"), width, height);
    gl.uniform4f(show.at("frame"), box.x, box.y, (box.height * PLATE.width) / PLATE.height, box.height);
    gl.uniform3fv(show.at("paper"), rgb(colours.paper));
    gl.uniform3fv(show.at("ink"), rgb(colours.ink));
    gl.uniform1f(show.at("glow"), colours.glow);
    gl.uniform1f(show.at("hint"), clean ? 0 : hint * 0.55);
    gl.uniform1f(show.at("press"), clean ? 0 : press);
    gl.uniform4fv(show.at("scars"), scarring());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  let size = { width: 1, height: 1 };
  const resize = () => {
    const ratio = Math.min(devicePixelRatio, [2, 1.5, 1][level]) * grain();
    canvas.width = Math.round(size.width * ratio);
    canvas.height = Math.round(size.height * ratio);
  };
  const stopSizing = onSize(host, (width, height) => {
    size = { width, height };
    resize();
  });
  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds) {
      // Em aparelho lento a tinta anda mais devagar, e o teclado continua respondendo.
      owed = Math.min([6, 3, 1][level], owed + seconds * 130);
      for (; owed >= 1 && left > 0; owed--, left--) step();
      hint += ((mould ? 0 : 1) - hint) * (1 - Math.exp(-seconds * 4));
      press *= Math.exp(-seconds * 7);
      const ratio = canvas.width / size.width;
      const { x, y, height } = frame(size.width, size.height);
      draw(canvas.width, canvas.height, { x: x * ratio, y: y * ratio, height: height * ratio });
    },
  });

  return {
    paint(next: Ink) {
      colours = next;
    },
    /** Uma tecla: a gota dela e o molde que o ritmo pede até aqui. */
    press(seed: Seed, next: Mould, cuts: Scar[], last: boolean) {
      goal = next;
      mould ??= structuredClone(next);
      scars = cuts;
      seeds.push(seed);
      left = last ? 420 : 110;
      press = still ? 0 : 1;
    },
    clear() {
      mould = goal = null;
      scars = [];
      seeds = [];
      left = 0;
      wipe();
    },
    /** A digital em alta, com espaço embaixo para a legenda. */
    sheet(): HTMLCanvasElement {
      const paper = document.createElement("canvas");
      Object.assign(paper, SHEET);
      Object.assign(canvas, SHEET);
      const height = SHEET.height * 0.73;
      draw(SHEET.width, SHEET.height, { x: (SHEET.width - (height * PLATE.width) / PLATE.height) / 2, y: SHEET.height * 0.05, height }, true);
      paper.getContext("2d")!.drawImage(canvas, 0, 0);
      resize();
      return paper;
    },
    stop() {
      loop.stop();
      stopSizing();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
