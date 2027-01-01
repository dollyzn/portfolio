import type { Pose } from "./read";

/** O que o desenho mostra, já amaciado. */
export type Look = Pose & { /** Para onde os olhos vão, de -1 a 1. */ gaze: [number, number]; /** Quanto os chifres balançam. */ horns: [number, number]; /** O pulo da batida, de 0 a 1. */ hop: number; time: number };
export type Clay = { skin: string; deep: string; lip: string; tongue: string; rim: string };

const VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner; gl_Position = vec4(corner, 0.0, 1.0); }`;
/** Massinha por contas: bolas que se fundem, e um raio por ponto da tela. */
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform vec4 mouth; // abertura, largura, bico, inclinação
uniform vec4 brows; // altura, pulo, olho esquerdo, olho direito
uniform vec4 gaze;  // olhar, chifres
uniform vec3 skin; uniform vec3 deep; uniform vec3 lip; uniform vec3 tongue; uniform vec3 rim;
uniform float near; uniform float dot_;
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float carve(float a, float b, float k) { return -melt(-a, b, k); }
float egg(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.0) / b; }
float stick(vec3 p, vec3 a, vec3 b, float r, float s) { vec3 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return length(q - d * h) - mix(r, s, h); }

vec3 hole;  // centro da boca
vec3 wide;  // tamanho dela
float open;
vec3 pose(vec3 p) {
  p.y -= brows.y * 0.07;
  p.y += 1.15; p.xy = turn(mouth.w * -0.42) * p.xy; p.y -= 1.15;
  // O pulo achata e estica, sem mudar o volume.
  float squash = 1.0 - brows.y * 0.05; p.y /= squash; p.xz *= mix(1.0, squash, 0.5);
  p.xz = turn(-gaze.x * 0.16) * p.xz; p.yz = turn(gaze.y * 0.1) * p.yz;
  return p;
}
float skull(vec3 p) {
  float d = egg(p - vec3(0.0, 0.24, 0.0), vec3(1.06, 0.98, 0.92));
  d = melt(d, egg(p - vec3(0.0, -0.5 - open * 0.3, 0.05), vec3(0.9 + mouth.y * 0.07 - mouth.z * 0.06, 0.62 + open * 0.14, 0.82)), 0.5);
  float side = abs(p.x);
  vec3 q = vec3(side, p.yz);
  d = melt(d, length(q - vec3(0.6 + mouth.y * 0.04, -0.2 + mouth.y * 0.07, 0.52)) - 0.25 - mouth.y * 0.05, 0.22);
  float s = sign(p.x);
  d = melt(d, stick(q, vec3(0.5, 0.98, 0.0), vec3(0.74, 1.42, -0.05) + vec3(gaze.z * s, gaze.w - 0.05 * abs(gaze.z), 0.0), 0.17, 0.085), 0.2);
  d = melt(d, length(q - (vec3(0.76, 1.46, -0.05) + vec3(gaze.z * s * 1.05, gaze.w, 0.0))) - 0.135, 0.06);
  d = melt(d, egg(p - vec3(0.0, 0.06, 0.95), vec3(0.17, 0.13, 0.14)), 0.07);
  return d;
}
float cave(vec3 p) { p.y -= mouth.y * p.x * p.x * 0.55; return egg(p - hole, wide); }
float lids(vec3 p) {
  float s = p.x > 0.0 ? brows.w : brows.z;
  vec3 q = vec3(abs(p.x), p.yz) - vec3(0.37, 0.4, 0.7);
  float d = length(q) - 0.305;
  float edge = mix(0.2, -0.22, s) + brows.x * 0.05 * (1.0 - s);
  return max(d, (edge - q.y * 0.94 + q.z * 0.18 - 0.02) * 0.9);
}
float eyes(vec3 p) { return length(vec3(abs(p.x), p.yz) - vec3(0.37, 0.4, 0.7)) - 0.28; }
float brow(vec3 p) {
  float up = brows.x; vec3 q = vec3(abs(p.x), p.yz);
  float inner = up * 0.24;
  float outer = up > 0.0 ? up * 0.24 : up * -0.02;
  vec3 a = vec3(0.18 + up * 0.03, 0.8 + inner, 0.95), b = vec3(0.6, 0.76 + outer, 0.84);
  vec3 m = (a + b) * 0.5 + vec3(0.0, 0.07 + up * 0.03, 0.03);
  return melt(stick(q, a, m, 0.085, 0.1), stick(q, m, b, 0.1, 0.06), 0.06);
}
float lick(vec3 p) { return egg(p - hole - vec3(0.0, -wide.y * 0.66, -0.2), vec3(wide.x * 0.72, 0.13 + open * 0.05, 0.34)); }
float ivory(vec3 p) { vec3 q = p - hole - vec3(0.0, wide.y * 0.92 - 0.02, -0.03); q.y -= mouth.y * p.x * p.x * 0.55; vec3 b = vec3(wide.x * 0.62, 0.05, 0.05); return length(max(abs(q) - b, 0.0)) - 0.045; }
/** Os dentes ficam dentro da boca. */
float teeth(vec3 p) { return max(ivory(p), cave(p) + 0.012); }
float scene(vec3 p) {
  float body = carve(skull(p), cave(p), 0.09);
  float d = min(body, min(lids(p), min(eyes(p), brow(p))));
  if (open > 0.02) d = min(d, lick(p));
  if (open > 0.16) d = min(d, teeth(p));
  return d;
}
void main() {
  open = mouth.x;
  float beak = mouth.z;
  hole = vec3(0.0, -0.4 - open * 0.17, 0.86);
  wide = vec3(mix(0.4, 0.2, beak) + mouth.y * 0.13 - open * 0.03, 0.035 + open * 0.36 + beak * 0.05, 0.42);
  vec2 uv = at * near;
  vec3 from = vec3(0.0, 0.12, 6.2), ray = normalize(vec3(uv, -3.4));
  // Um raio que nem passa perto do bicho não custa nada.
  float b = dot(from, ray), c = dot(from, from) - 5.2;
  if (b * b - c < 0.0) { colour = vec4(0.0); return; }
  float t = 4.0, edge = 1.0, close = 0.0; bool hit = false; vec3 p;
  for (int i = 0; i < 46; i++) {
    p = pose(from + ray * t); float d = scene(p) * 0.86;
    // Um raio que passa raspando pinta um pouco: é o que deixa o contorno liso.
    float miss = d / (t * dot_);
    if (miss < edge) { edge = miss; close = t; }
    if (d < 0.0022) { hit = true; edge = 0.0; break; }
    t += d; if (t > 8.4) break;
  }
  if (edge >= 1.0) { colour = vec4(0.0); return; }
  if (!hit) p = pose(from + ray * close);
  vec2 e = vec2(1.0, -1.0) * 0.004;
  vec3 n = normalize(e.xyy * scene(p + e.xyy) + e.yyx * scene(p + e.yyx) + e.yxy * scene(p + e.yxy) + e.xxx * scene(p + e.xxx));
  float body = carve(skull(p), cave(p), 0.09), lid = lids(p), eye = eyes(p), hair = brow(p);
  float least = min(body, min(lid, min(eye, hair)));
  vec3 base = skin; float gloss = 0.28;
  if (open > 0.02 && lick(p) < least) { base = tongue; gloss = 0.7; least = lick(p); }
  else if (open > 0.16 && teeth(p) < least) { base = vec3(0.98, 0.96, 0.9); gloss = 0.5; }
  else if (hair <= least) { base = deep; gloss = 0.16; }
  else if (lid <= least) { base = mix(skin, deep, 0.3); }
  else if (eye <= least) {
    float s = sign(p.x); vec3 q = vec3(abs(p.x), p.yz) - vec3(0.37, 0.4, 0.7);
    vec3 look = normalize(vec3((gaze.x * 0.42) * s - 0.1, gaze.y * 0.34, 1.0));
    float ring = dot(normalize(q), look);
    base = mix(vec3(0.99, 0.98, 0.95), vec3(0.04, 0.02, 0.07), smoothstep(0.872, 0.886, ring));
    gloss = 1.0;
    // O brilho do olho não se mexe com o olhar.
    base = mix(base, vec3(1.0), smoothstep(0.978, 0.984, dot(normalize(q), normalize(vec3(-0.3 * s, 0.42, 1.0)))));
  } else {
    float way = cave(p);
    float deepIn = smoothstep(0.02, 0.12, -skull(p));
    base = mix(skin, lip, smoothstep(0.1, 0.045, way));
    base = mix(base, vec3(0.2, 0.02, 0.1), deepIn);
    // As bochechas e a ponta dos chifres pegam um pouco da cor da boca.
    base = mix(base, lip, 0.34 * smoothstep(0.3, 0.05, length(vec3(abs(p.x), p.yz) - vec3(0.68, -0.12, 0.66))) * (0.5 + 0.5 * max(0.0, mouth.y)));
    base = mix(base, lip, smoothstep(1.28, 1.36, p.y) * 0.9);
    gloss *= 1.0 - deepIn;
  }
  // A marca dos dedos na massinha.
  vec3 w = p * 9.0;
  n = normalize(n + 0.045 * vec3(sin(w.y * 1.7 + sin(w.x * 1.3)), sin(w.z * 1.9 + sin(w.y * 1.1)), sin(w.x * 1.5 + sin(w.z * 1.7))) * (gloss < 0.9 ? 1.0 : 0.0));
  vec3 sun = normalize(vec3(-0.55, 0.9, 0.85));
  float lit = dot(n, sun), wrap = clamp(lit * 0.62 + 0.38, 0.0, 1.0);
  float shade = clamp(scene(p + n * 0.16) / 0.16, 0.25, 1.0);
  vec3 tone = base * (mix(vec3(0.5, 0.42, 0.72), vec3(1.16, 1.1, 1.0), wrap) * mix(0.55, 1.0, shade));
  float side = pow(1.0 - clamp(dot(n, -ray), 0.0, 1.0), 2.6);
  tone += rim * side * 0.5 * shade;
  tone += vec3(1.0) * gloss * pow(clamp(dot(reflect(ray, n), sun), 0.0, 1.0), 26.0) * shade;
  colour = vec4(pow(clamp(tone, 0.0, 1.0), vec3(0.92)), 1.0) * (1.0 - edge);
}`;

const rgb = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number];
/** Quanto do mundo cabe na metade do lado menor da tela. */
export const NEAR = 1.34;

/** O bicho, em uma tela própria. Quem chama põe no lugar. */
export function createClay(colours: Clay) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("webgl2");
  const program = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const spot = Object.fromEntries(["mouth", "brows", "gaze", "skin", "deep", "lip", "tongue", "rim", "near", "dot_"].map((name) => [name, gl.getUniformLocation(program, name)]));
  const paint = (next: Clay) => {
    for (const name of ["skin", "deep", "lip", "tongue", "rim"] as const) gl.uniform3fv(spot[name], rgb(next[name]));
  };
  paint(colours);
  gl.uniform1f(spot.near, NEAR);
  return {
    canvas,
    paint,
    /** Sempre quadrada. */
    size(side: number) {
      canvas.width = canvas.height = Math.round(side);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(spot.dot_, (2 * NEAR) / canvas.width / 3.4);
    },
    draw({ mouth, wide, brow, tilt, lids, gaze, horns, hop }: Look) {
      gl.uniform4f(spot.mouth, mouth, Math.max(0, wide), Math.max(0, -wide), tilt);
      gl.uniform4f(spot.brows, brow, hop, lids[0], lids[1]);
      gl.uniform4f(spot.gaze, gaze[0], gaze[1], horns[0], horns[1]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    stop() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
