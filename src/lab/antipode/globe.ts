import { createLoop, grain, onSize } from "../loop";
import { placeOf, sunAt, vectorOf, type Place, type Vector } from "./geo";
import { tunnelOf } from "./trip";

export type Atlas = { space: string; sea: string; land: string; night: string; line: string; pin: string; glow: string };

/** A travessia inteira, em segundos. */
export const CROSSING = 5;
const FAR = 3.5;
/** Metade da altura da tela a um passo da câmera. */
const LENS = 0.42;

const VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner; gl_Position = vec4(corner, 0.0, 1.0); }`;
/** Quantos túneis antigos continuam desenhados dentro da Terra. */
export const KEPT = 12;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform sampler2D map; uniform vec2 screen; uniform vec2 shift; uniform float size;
uniform mat3 view; uniform float away; uniform vec3 sun; uniform vec3 pin; uniform vec3 goal; uniform float low; uniform vec3 ways[${KEPT * 2}]; uniform int dug; uniform float journey; uniform float time;
uniform vec3 space; uniform vec3 sea; uniform vec3 land; uniform vec3 night; uniform vec3 line; uniform vec3 mark; uniform vec3 glow;
const float PI = 3.14159265;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float cloud(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.15; }

/** Traços em volta de um valor inteiro, com a mesma grossura em qualquer distância. */
float ruled(float value, float thick) { float wide = fwidth(value); return 1.0 - smoothstep(wide * thick, wide * (thick + 1.0), abs(fract(value - 0.5) - 0.5)); }

vec4 ground(vec3 p, bool front) {
  float lat = asin(clamp(p.y, -1.0, 1.0));
  float lon = atan(-p.z, p.x);
  float solid = smoothstep(0.42, 0.58, textureLod(map, vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI), 0.0).r);
  float lit = smoothstep(-0.16, 0.1, dot(p, sun));
  vec3 water = mix(night, sea, lit);
  vec3 earth = mix(mix(night, land, 0.42), land, lit);
  // Terra em hachura, como em mapa gravado: mais cheia no lado escuro.
  float tone = ruled(lat * 57.2958 * 0.9, mix(1.5, 0.75, lit));
  vec3 ink = mix(water, earth, solid * mix(0.8, 1.0, tone));
  float net = max(ruled(lat * 57.2958 / 15.0, 0.35), abs(lat) < 1.4 ? ruled(lon * 57.2958 / 15.0, 0.35) : 0.0);
  ink = mix(ink, line, net * 0.22 * (1.0 - solid * 0.6));
  return vec4(ink, front ? mix(0.8, 0.97, solid) : 0.2 + solid * 0.6);
}

/** O quanto um raio passa perto de um túnel reto, e onde, em raios da Terra a partir da boca. */
vec2 needle(vec3 from, vec3 ray, vec3 a, vec3 b) {
  vec3 u = b - a;
  float size = length(u);
  if (size < 1e-3) return vec2(9.0, 0.0);
  u /= size;
  vec3 w = from - a;
  float k = dot(u, ray);
  float along = clamp((dot(u, w) - k * dot(ray, w)) / max(1.0 - k * k, 1e-5), 0.0, size);
  return vec2(length(cross(a + u * along - from, ray)), along);
}

vec3 planet(vec2 p) {
  vec3 from = view[2] * away;
  vec3 ray = normalize(view[0] * p.x * ${LENS} + view[1] * p.y * ${LENS} - view[2]);
  float b = dot(from, ray);
  float c = dot(from, from) - 1.0;
  float h = b * b - c;
  float edge = sqrt(max(0.0, dot(from, from) - b * b));
  vec3 base = space;
  float stars = step(0.9985, hash(floor((p + shift) * 190.0))) * smoothstep(1.05, 1.4, edge);
  base += stars * 0.5 * (1.0 - step(0.5, space.g));
  if (edge > 1.0) base = mix(base, glow, exp(-(edge - 1.0) * 9.0) * 0.55 * smoothstep(-0.7, 0.5, dot(normalize(from + ray * -b), sun)));
  if (h < 0.0) return base;
  float root = sqrt(h);
  vec3 near = from + ray * (-b - root);
  vec3 back = from + ray * (-b + root);
  vec4 behind = ground(back, false);
  vec3 result = mix(mix(base, sea, 0.4), behind.rgb, behind.a * 0.5);
  // A agulha que atravessa a Terra, de um lado ao outro.
  float old = 0.0;
  for (int at = 0; at < dug; at++) old = max(old, 1.0 - smoothstep(0.002, 0.008, needle(from, ray, ways[at * 2], ways[at * 2 + 1]).x));
  result = mix(result, mix(mark, glow, 0.35), old * 0.55);
  vec2 way = needle(from, ray, pin, goal);
  float beam = 1.0 - smoothstep(0.004, 0.011, way.x);
  float dash = smoothstep(0.3, 0.4, abs(fract(way.y * 9.0 - time * 0.9) - 0.5) * 2.0);
  result = mix(result, mark, beam * mix(0.35, 1.0, dash));
  float exitSpot = acos(clamp(dot(back, goal), -1.0, 1.0));
  result = mix(result, mark, (1.0 - smoothstep(0.028, 0.034, exitSpot))  * 0.8);
  vec4 front = ground(near, true);
  result = mix(result, front.rgb, front.a);
  result = mix(result, mix(mark, glow, 0.35), old * 0.28);
  result = mix(result, mark, beam * 0.3);
  for (int which = 0; which < 2; which++) {
    float spot = acos(clamp(dot(near, which == 0 ? pin : goal), -1.0, 1.0));
    float wave = fract(time * 0.45);
    float core = 1.0 - smoothstep(0.022, 0.028, spot);
    float ring = (1.0 - smoothstep(0.004, 0.009, abs(spot - 0.03 - wave * 0.13))) * (1.0 - wave);
    result = mix(result, mark, max(core, ring) );
  }
  float rim = pow(1.0 - max(0.0, dot(near, -ray)), 3.0);
  return mix(result, glow, rim * 0.42);
}

/** As camadas, da crosta ao núcleo. */
vec3 strata(float deep) {
  vec3 crust = vec3(0.10, 0.07, 0.09);
  vec3 mantle = vec3(0.62, 0.08, 0.05);
  vec3 hot = vec3(0.98, 0.36, 0.05);
  vec3 outer = vec3(1.0, 0.76, 0.2);
  vec3 inner = vec3(1.0, 0.97, 0.86);
  vec3 rock = mix(hot, mantle, smoothstep(0.5, 0.92, deep));
  rock = mix(rock, crust, smoothstep(0.93, 0.985, deep));
  rock = mix(outer, rock, smoothstep(0.4, 0.55, deep));
  return mix(inner, rock, smoothstep(0.1, 0.32, deep));
}
vec3 tunnel(vec2 p, float part) {
  float r = length(p);
  float ahead = 0.16 / max(r, 0.03);
  float run = part * 26.0 + ahead * 5.0;
  vec2 wall = p / max(r, 1e-4);
  float grain = cloud(vec2(wall.x * 2.6 + run * 0.7, wall.y * 2.6 + run * 0.4));
  float streak = noise(wall * 9.0 + vec2(run * 0.35, 20.0));
  // Um túnel curto não chega ao núcleo: a conta é a distância até o centro, ao longo da corda.
  float middle = clamp(part + min(0.3, ahead * 0.05), 0.0, 1.0) * 2.0 - 1.0;
  float deep = sqrt(mix(low * low, 1.0, middle * middle));
  vec3 rock = strata(deep + (grain - 0.5) * 0.14);
  rock *= 0.55 + grain * 0.62 + streak * 0.2;
  float bands = smoothstep(0.42, 0.5, abs(fract(run * 0.32 + grain * 0.5) - 0.5));
  rock *= 1.0 - bands * 0.22;
  return mix(rock, strata(max(0.0, deep - 0.25)) * 1.15, exp(-r * 7.0) * 0.8);
}

void main() {
  vec2 p = at * vec2(screen.x / screen.y, 1.0);
  vec2 q = (p - shift) / size;
  float r = length(p - shift * (1.0 - smoothstep(0.0, 0.2, journey)));
  if (journey <= 0.0) { colour = vec4(planet(q), 1.0); return; }
  float ragged = (cloud(p * 5.0) - 0.5) * 0.1;
  float open = smoothstep(0.14, 0.34, journey) * 2.6;
  float leave = smoothstep(0.78, 0.97, journey) * 2.6;
  vec3 result = planet(q);
  if (journey < 0.4 || journey > 0.77) {
    float hole = journey < 0.5 ? 1.0 - smoothstep(open - 0.03, open + 0.01, r + ragged * step(0.001, open)) : smoothstep(leave - 0.01, leave + 0.03, r + ragged);
    if (journey < 0.5 && open <= 0.0) hole = 0.0;
    result = mix(result, tunnel(p, clamp((journey - 0.14) / 0.76, 0.0, 1.0)), hole);
  } else result = tunnel(p, clamp((journey - 0.14) / 0.76, 0.0, 1.0));
  colour = vec4(result, 1.0);
}`;

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
const unit = ([x, y, z]: Vector): Vector => {
  const long = Math.hypot(x, y, z) || 1;
  return [x / long, y / long, z / long];
};
const across = (a: Vector, b: Vector): Vector => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ease = (value: number) => value * value * (3 - 2 * value);
const step = (from: number, to: number, value: number) => ease(Math.min(1, Math.max(0, (value - from) / (to - from))));

/** Direita, cima e frente de quem olha para `place`, com o norte para cima. */
function basisAt(place: Place): [Vector, Vector, Vector] {
  const front = vectorOf({ lat: Math.max(-88, Math.min(88, place.lat)), lon: place.lon });
  const right = unit(across([0, 1, 0], front));
  return [right, across(front, right), front];
}

type Options = {
  atlas: Atlas;
  map: ImageBitmap;
  still: boolean;
  start: Place;
  /** Onde fica o centro do globo e o tamanho dele: em alturas de meia tela, a partir do meio. */
  frame(width: number, height: number): { x: number; y: number; size: number };
  onArrive(place: Place): void;
};

export function mountGlobe(host: HTMLElement, { atlas, map, still, start, frame, onArrive }: Options) {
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
  const at = (name: string) => gl.getUniformLocation(program, name);
  const spots = Object.fromEntries(["screen", "shift", "size", "view", "away", "sun", "pin", "goal", "low", "ways", "dug", "journey", "time", "space", "sea", "land", "night", "line", "mark", "glow"].map((name) => [name, at(name)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, map);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const paint = (next: Atlas) => {
    for (const [name, key] of [["space", "space"], ["sea", "sea"], ["land", "land"], ["night", "night"], ["line", "line"], ["mark", "pin"], ["glow", "glow"]] as const) gl.uniform3fv(spots[name], rgb(next[key]));
  };
  paint(atlas);

  let width = 1;
  let height = 1;
  let level = 0;
  const resize = () => {
    const ratio = Math.min(devicePixelRatio, [2, 1.25, 0.8][level]) * grain();
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(spots.screen, canvas.width, canvas.height);
  };
  const stopSizing = onSize(host, (w, h) => {
    [width, height] = [w, h];
    resize();
  });

  /** Para onde a câmera olha, e para onde ela vai. */
  const eye = { ...start, lon: start.lon - (still ? 0 : 70) };
  let goal: Place = { lat: start.lat * 0.6, lon: start.lon + 24 };
  let pin = start;
  let exit: Place = { lat: -start.lat, lon: start.lon + 180 };
  let tunnel = tunnelOf(pin, exit);
  const ways: Vector[] = [];
  let ahead = 0;
  let time = 0;
  let journey = -1;
  let turned = false;
  let before = 0;

  const nearer = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180;
  const lay = () => {
    const { x, y, size } = frame(width, height);
    return { x, y, size };
  };

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds, now) {
      time += seconds;
      // Em aparelho lento a travessia perde quadros, mas não demora mais.
      const passed = Math.min(0.25, (now - before) / 1000);
      before = now;
      if (journey >= 0) {
        journey += still ? 1 : passed / (CROSSING * (0.55 + 0.45 * Math.sqrt(1 - tunnel.low ** 2)));
        if (journey > 0.5 && !turned) {
          // No centro da Terra, a câmera já se vira para a saída.
          turned = true;
          goal = placeOf(vectorOf(exit));
          Object.assign(eye, goal);
        }
        if (journey >= 1) {
          journey = -1;
          ways.push(vectorOf(pin), vectorOf(exit));
          if (ways.length > KEPT * 2) ways.splice(0, 2);
          onArrive(goal);
        }
      } else {
        const pull = 1 - Math.exp(-seconds * 3.4);
        eye.lat += (goal.lat - eye.lat) * pull;
        eye.lon += nearer(eye.lon, goal.lon) * pull;
      }
      const part = Math.max(0, journey);
      if (journey >= 0 && !turned) {
        const pull = step(0, 0.16, part);
        eye.lat += (pin.lat - eye.lat) * pull;
        eye.lon += nearer(eye.lon, pin.lon) * pull;
      }
      const { x, y, size } = lay();
      const away = journey < 0 ? FAR : part < 0.5 ? FAR - step(0, 0.3, part) * (FAR - 1.12) : FAR - (1 - step(0.76, 1, part)) * (FAR - 1.12);
      const centred = journey < 0 ? 0 : step(0, 0.16, part) * (1 - step(0.8, 1, part));
      const [right, up, front] = basisAt(eye);
      gl.uniform2f(spots.shift, x * (1 - centred), y * (1 - centred));
      gl.uniform1f(spots.size, size);
      gl.uniformMatrix3fv(spots.view, false, [...right, ...up, ...front]);
      gl.uniform1f(spots.away, away);
      gl.uniform3fv(spots.sun, vectorOf(sunAt(Date.now() + ahead)));
      gl.uniform3fv(spots.pin, vectorOf(pin));
      gl.uniform3fv(spots.goal, vectorOf(exit));
      gl.uniform1f(spots.low, tunnel.low);
      gl.uniform1i(spots.dug, ways.length / 2);
      if (ways.length) gl.uniform3fv(spots.ways, ways.flat());
      gl.uniform1f(spots.journey, still ? 0 : part);
      gl.uniform1f(spots.time, still ? 0.4 : time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  });

  return {
    canvas,
    paint,
    /** O lugar debaixo de um ponto da tela, em pixels, ou vazio fora do globo. */
    under(px: number, py: number): Place | null {
      const { x, y, size } = lay();
      const sx = (((px / width) * 2 - 1) * (width / height) - x) / size;
      const sy = (1 - (py / height) * 2 - y) / size;
      const [right, up, front] = basisAt(eye);
      const ray = unit([0, 1, 2].map((axis) => right[axis] * sx * LENS + up[axis] * sy * LENS - front[axis]) as Vector);
      const from = front.map((value) => value * FAR) as Vector;
      const b = from[0] * ray[0] + from[1] * ray[1] + from[2] * ray[2];
      const h = b * b - (FAR * FAR - 1);
      if (h < 0) return null;
      const far = -b - Math.sqrt(h);
      return placeOf([0, 1, 2].map((axis) => from[axis] + ray[axis] * far) as Vector);
    },
    /** A agulha: de onde sai e onde chega. */
    aim(from: Place, to: Place) {
      if (journey >= 0) return;
      [pin, exit, tunnel] = [from, to, tunnelOf(from, to)];
    },
    /** O relógio da luz, em ms à frente do de agora. */
    shift: (to: number) => void (ahead = to),
    /** Esquece os túneis. */
    clear: () => void (ways.length = 0),
    turn(dLat: number, dLon: number) {
      goal = { lat: Math.max(-80, Math.min(80, goal.lat + dLat)), lon: goal.lon + dLon };
    },
    get looking(): Place {
      return { lat: goal.lat, lon: nearer(0, goal.lon) };
    },
    get busy() {
      return journey >= 0;
    },
    cross(from: Place, to: Place) {
      if (journey >= 0) return;
      this.aim(from, to);
      turned = false;
      journey = 0;
    },
    stop() {
      loop.stop();
      stopSizing();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
