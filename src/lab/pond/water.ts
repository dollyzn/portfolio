import type { Greens } from "./koi";
import type { Point, Rect } from "./pond";

export type Water = { deep: string; shallow: string; stone: string; light: string; shade: string; paper: string; greens: Greens };
/** Uma onda: onde nasceu, quando e com que força. */
export type Ripple = Point & { since: number; force: number };
export const RIPPLES = 14;

const VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner * vec2(0.5, -0.5) + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform sampler2D fish; uniform sampler2D leaves; uniform vec2 view; uniform vec2 origin; uniform float time; uniform float calm;
uniform vec4 drops[${RIPPLES}]; uniform vec4 panes[2]; uniform float split;
uniform vec3 deep; uniform vec3 shallow; uniform vec3 stone; uniform vec3 light; uniform vec3 paper;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
/** Pedras do fundo: a distância até a borda da célula mais próxima. */
vec2 pebble(vec2 p) {
  vec2 cell = floor(p); float first = 9.0, second = 9.0, name = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = cell + vec2(x, y); vec2 d = g + 0.5 + (vec2(hash(g), hash(g + 71.0)) - 0.5) * 0.8 - p; float far = length(d);
    if (far < first) { second = first; first = far; name = hash(g + 13.0); } else second = min(second, far);
  }
  return vec2(second - first, name);
}
/** A rede de luz que o sol desenha no fundo. */
float net(vec2 p, float t) {
  vec2 q = p + vec2(noise(p * 1.3 + t * 0.35), noise(p * 1.3 + 9.0 - t * 0.3)) * 1.5;
  float a = 1.0 - abs(noise(q * 1.25 + t * 0.22) * 2.0 - 1.0);
  float b = 1.0 - abs(noise(q * 1.9 - t * 0.26 + 4.0) * 2.0 - 1.0);
  return pow(a, 7.0) * 0.75 + pow(b, 9.0) * 0.6;
}
float box(vec2 p, vec4 r, float round) { vec2 q = abs(p - r.xy - r.zw * 0.5) - r.zw * 0.5 + round; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - round; }
void main() {
  vec2 p = at * view;
  vec2 world = p + origin;
  vec2 slope = vec2(noise(world * 0.013 + time * 0.3) - 0.5, noise(world * 0.013 + 40.0 - time * 0.27) - 0.5) * 0.35 * calm;
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec4 drop = drops[i];
    if (drop.w <= 0.0) continue;
    vec2 away = p - drop.xy; float far = length(away); float front = far - drop.z * 150.0;
    float ring = cos(front * 0.16) * exp(-front * front * 0.0009) * exp(-drop.z * 1.15) * drop.w;
    slope += away / max(far, 1.0) * ring;
  }
  vec2 bent = p + slope * 15.0;
  vec2 floorAt = bent + origin;
  float relief = noise(floorAt * 0.0032) * 0.65 + noise(floorAt * 0.009 + 5.0) * 0.35;
  vec3 water = mix(deep, shallow, smoothstep(0.2, 0.85, relief));
  vec2 rock = pebble(floorAt * 0.021);
  float bed = smoothstep(0.05, 0.3, rock.x);
  water = mix(water, mix(stone, water, 0.45 + rock.y * 0.3), bed * 0.55 * smoothstep(0.25, 0.75, relief));
  float shine = net(floorAt * 0.0105, time);
  water += light * shine * 0.42 * (0.4 + relief * 0.6);
  vec4 body = texture(fish, bent / view);
  water = mix(water, body.rgb / max(body.a, 0.001), body.a);
  water += light * shine * 0.1 * body.a;
  float glint = dot(slope, normalize(vec2(-0.6, -0.8)));
  water += light * smoothstep(0.28, 0.75, glint) * 0.5 - vec3(0.12) * smoothstep(0.25, 0.8, -glint);
  vec2 sway = slope * 3.0;
  float shade = texture(leaves, (bent - vec2(9.0, 14.0)) / view).a;
  water *= 1.0 - shade * 0.42;
  vec4 leaf = texture(leaves, (p + sway) / view);
  water = mix(water, leaf.rgb / max(leaf.a, 0.001), leaf.a);
  if (split > 0.5) {
    float edge = min(box(p, panes[0], 26.0), box(p, panes[1], 26.0));
    float hush = min(box(p - vec2(0.0, 14.0), panes[0], 26.0), box(p - vec2(0.0, 14.0), panes[1], 26.0));
    vec3 page = paper * (1.0 - 0.2 * exp(-max(hush, 0.0) * 0.045));
    // Quem passa por baixo do papel deixa só um vulto.
    page = mix(page, deep, texture(fish, p / view).a * 0.1);
    water = mix(water, page, smoothstep(-0.7, 0.7, edge));
  }
  colour = vec4(water, 1.0);
}`;

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

type Scene = {
  view: Rect;
  drops: Ripple[];
  now: number;
  /** O relógio da luz no fundo, em segundos. */
  time: number;
  still: boolean;
  /** Os dois recortes, quando o lago aparece por duas janelas de mentira. */
  panes: Rect[] | null;
};

/** A água em si: o fundo, a luz, as ondas e as duas folhas de desenho que ela distorce. */
export function createSurface(host: HTMLElement, water: Water) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("sem WebGL 2");
  host.append(canvas);
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.bindAttribLocation(program, 0, "corner");
  gl.linkProgram(program);
  gl.useProgram(program);
  const spots = Object.fromEntries(["fish", "leaves", "view", "origin", "time", "calm", "drops", "panes", "split", "deep", "shallow", "stone", "light", "paper"].map((name) => [name, gl.getUniformLocation(program, name)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  /** Uma folha de desenho que vira textura. */
  const sheet = (unit: number) => {
    const paint = document.createElement("canvas").getContext("2d")!;
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return {
      paint,
      begin(scale: number, view: Point) {
        paint.setTransform(1, 0, 0, 1, 0, 0);
        paint.clearRect(0, 0, paint.canvas.width, paint.canvas.height);
        paint.setTransform(scale, 0, 0, scale, -view.x * scale, -view.y * scale);
      },
      send() {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint.canvas);
      },
    };
  };
  const swimmers = sheet(0);
  const garden = sheet(1);
  gl.uniform1i(spots.fish, 0);
  gl.uniform1i(spots.leaves, 1);

  const paint = (next: Water) => {
    for (const name of ["deep", "shallow", "stone", "light", "paper"] as const) gl.uniform3fv(spots[name], rgb(next[name]));
  };
  paint(water);
  return {
    canvas,
    /** Onde os peixes são desenhados. */
    swimmers,
    /** Onde ficam as folhas de lótus. */
    garden,
    paint,
    resize(view: Rect, scale: number) {
      for (const target of [canvas, swimmers.paint.canvas, garden.paint.canvas]) {
        target.width = Math.round(view.width * scale);
        target.height = Math.round(view.height * scale);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(spots.view, view.width, view.height);
    },
    draw({ view, drops, now, time, still, panes }: Scene) {
      const waves = new Float32Array(RIPPLES * 4);
      drops.forEach(({ x, y, since, force }, at) => waves.set([x - view.x, y - view.y, (now - since) / 1000, force], at * 4));
      gl.uniform4fv(spots.drops, waves);
      gl.uniform2f(spots.origin, view.x, view.y);
      gl.uniform1f(spots.time, still ? 12 : time % 5000);
      gl.uniform1f(spots.calm, still ? 0.3 : 1);
      gl.uniform1f(spots.split, panes ? 1 : 0);
      if (panes) gl.uniform4fv(spots.panes, panes.flatMap(({ x, y, width, height }) => [x, y, width, height]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    stop() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
