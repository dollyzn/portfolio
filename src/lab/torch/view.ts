import { createLoop, grain, onSize } from "../loop";
import { createMuseum, REACH, starAt, STARS, WALL, WORKS, type Beam, type FindId, type Happening } from "./museum";
import { BIRD, DISH, dishWith, drawBird, eyesOf, GRAIN, GRAPES, paintWall, type Titles } from "./works";

export type Light = { /** A cor da lâmpada. */ lamp: [number, number, number]; /** O papel de parede, em cima e embaixo. */ wall: [string, string] };
type Options = {
  light: Light;
  titles: Titles;
  font: string;
  still: boolean;
  /** Para onde a luz vai, na parede. Vazio: a luz passeia sozinha. */
  target(): Beam | null;
  onFind(id: FindId, count: number): void;
  onHappen(what: Exclude<Happening, { what: "found" }>, /** De -1, esquerda, a 1, direita. */ pan: number, near: number): void;
  /** A luz andou: velocidade em telas por segundo. */
  onBeam?(speed: number): void;
};

const GLOW = 0.34;
const VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner * vec2(0.5, -0.5) + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform sampler2D sheet; uniform sampler2D relief; uniform sampler2D glow; uniform sampler2D bird;
uniform vec3 frame; uniform vec3 beam; uniform vec3 lamp; uniform vec4 perch; uniform vec2 sitter; uniform float time; uniform float steps;
const vec2 WALL = vec2(${WALL.width}.0, ${WALL.height}.0); const float FLOOR = ${WALL.floor}.0; const float REACH = ${REACH}.0;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec2 uv(vec2 p) { return p / WALL; }
/** O pássaro entra na cena como mais uma peça em relevo. */
vec4 figure(vec2 p) {
  vec2 q = (p - perch.xy) / perch.zw;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec4(0.0);
  return texture(bird, q);
}
float heightAt(vec2 p) { float wall = texture(relief, uv(p)).r * 30.0; vec4 body = figure(p); return mix(wall, 34.0 + body.r * 46.0, step(0.5, body.a)); }
/** Os olhos da senhora: dois pontos que seguem a luz, menos quando ela está no rosto. */
vec3 eyes(vec2 p, vec3 base) {
  for (int side = -1; side <= 1; side += 2) {
    vec2 eye = sitter + vec2(float(side) * 26.0, 0.0);
    vec2 away = beam.xy - eye;
    vec2 look = normalize(away + 0.001) * min(5.0, length(away) * 0.016) * vec2(1.3, 0.6) * smoothstep(REACH * 0.55, REACH * 1.1, length(away));
    vec2 q = p - eye;
    float white = smoothstep(1.06, 0.94, length(q / vec2(13.0, 7.4)));
    base = mix(base, vec3(0.93, 0.89, 0.82) * (1.0 - 0.3 * smoothstep(-2.0, -7.0, q.y)), white);
    float iris = smoothstep(6.6, 5.4, length(q - look)) * white;
    base = mix(base, vec3(0.2, 0.28, 0.2), iris);
    base = mix(base, vec3(0.02), smoothstep(3.4, 2.5, length(q - look)) * white);
    base = mix(base, vec3(1.0), smoothstep(1.7, 0.9, length(q - look - vec2(-1.8, -2.0))) * white);
    base = mix(base, vec3(0.22, 0.11, 0.07), smoothstep(0.16, 0.05, abs(length(q / vec2(13.6, 8.0)) - 1.0)) * step(q.y, 1.0) * 0.85);
  }
  return base;
}
vec3 lightOn(vec2 p, vec3 base, float gloss, float secret, vec3 normal, float shade) {
  vec2 eye = vec2(frame.x + frame.y * 0.5, 940.0);
  vec2 away = beam.xy - eye; float reach = length(away);
  vec2 along = away / max(reach, 1.0);
  vec2 d = p - beam.xy;
  // De lado, o círculo de luz se estica na parede.
  d = vec2(dot(d, along) / (1.0 + reach / 3200.0), dot(d, vec2(-along.y, along.x)));
  float r = length(d) / REACH;
  float core = smoothstep(1.02, 0.6, r) * (0.62 + 0.55 * exp(-r * r * 5.0));
  float ring = 0.13 * exp(-pow((r - 0.86) * 13.0, 2.0));
  float spill = 0.05 * exp(-max(r - 0.9, 0.0) * 1.5);
  vec3 from = normalize(vec3(beam.xy + (eye - beam.xy) * 0.42 - p, 210.0));
  float facing = max(dot(normal, from), 0.0);
  float shine = pow(max(dot(normal, normalize(from + vec3(0.0, 0.0, 1.0))), 0.0), 46.0) * gloss;
  vec3 light = lamp * (core * 1.25 + ring + spill) * beam.z * shade;
  vec3 seen = base * light * facing * 1.55 + light * shine * 0.9;
  float graze = smoothstep(0.5, 0.84, r) * smoothstep(1.3, 0.98, r) * beam.z;
  seen += secret * graze * vec3(0.32, 0.85, 0.9) * 0.34;
  return seen;
}
void main() {
  vec2 screen = at * vec2(frame.y, WALL.y);
  vec2 p = vec2(frame.x + screen.x, screen.y);
  // O chão encerado devolve a parede de cabeça para baixo.
  float mirror = step(FLOOR, p.y);
  vec2 shown = mix(p, vec2(p.x + (hash(floor(p * 0.7)) - 0.5) * 5.0, FLOOR - (p.y - FLOOR) * 1.5), mirror);
  vec2 e = vec2(1.3, 0.0);
  float h = heightAt(shown);
  vec3 normal = normalize(vec3(heightAt(shown - e.xy) - heightAt(shown + e.xy), heightAt(shown - e.yx) - heightAt(shown + e.yx), 4.2));
  vec3 base = texture(sheet, uv(shown)).rgb;
  base = eyes(shown, base);
  vec4 map = texture(relief, uv(shown));
  float gloss = map.g; float secret = map.b;
  vec4 body = figure(shown);
  float there = smoothstep(0.35, 0.75, body.a);
  base = mix(base, mix(vec3(0.17, 0.11, 0.06), vec3(0.62, 0.42, 0.2), body.r) * (0.9 + 0.2 * hash(floor(shown))) + vec3(0.0, 0.1, 0.08) * smoothstep(0.5, 0.2, body.r), there);
  base *= mix(1.0, smoothstep(0.02, 0.12, body.r), there);
  gloss = mix(gloss, 0.95, there); secret *= 1.0 - there;
  // A sombra: quem está mais alto no caminho até a lâmpada tapa a luz.
  vec2 way = beam.xy + (vec2(frame.x + frame.y * 0.5, 940.0) - beam.xy) * 0.42 - shown;
  float reach = length(way); way /= max(reach, 1.0);
  float shade = 1.0; float jitter = hash(at * 971.0 + time);
  for (float step_ = 0.0; step_ < steps; step_++) {
    float gone = (step_ + 0.3 + jitter) / steps * 74.0;
    float needed = h + 3.0 + gone * (210.0 / max(reach, 60.0)) * 0.62;
    shade = min(shade, 1.0 - clamp((heightAt(shown + way * gone) - needed) / 9.0, 0.0, 1.0));
  }
  vec3 seen = lightOn(shown, base, gloss, secret, normal, mix(0.12, 1.0, shade));
  // No escuro sobra um azul de janela, que mal mostra as formas.
  seen += base * vec3(0.014, 0.022, 0.04) * (0.6 + normal.z * 0.4);
  seen += texture(glow, uv(shown)).rgb;
  if (mirror > 0.5) {
    vec3 wood = texture(sheet, uv(p)).rgb;
    float fade = exp(-(p.y - FLOOR) * 0.011);
    seen = seen * 0.3 * fade + lightOn(p, wood, 0.4, 0.0, vec3(0.0, 0.0, 1.0), 1.0) * 0.75 + wood * vec3(0.01, 0.016, 0.03);
  }
  // Poeira, só dentro do facho.
  for (float layer = 0.0; layer < 2.0; layer++) {
    vec2 drift = p * (0.011 + layer * 0.006) + vec2(time * 0.05, -time * 0.034 - layer * 5.0);
    vec2 cell = floor(drift); vec2 spot = vec2(hash(cell), hash(cell + 7.0)) * 0.7 + 0.15;
    float mote = smoothstep(0.045, 0.0, length(fract(drift) - spot)) * step(0.55, hash(cell + 3.0));
    seen += lamp * mote * smoothstep(1.1, 0.2, length(p - beam.xy) / REACH) * beam.z * 0.34;
  }
  seen *= 1.0 - 0.35 * pow(length((at - 0.5) * vec2(1.0, 0.8)) * 1.35, 3.0);
  seen = 1.0 - exp(-seen * 1.5);
  colour = vec4(pow(seen, vec3(0.9)) + (hash(at * 1733.0 + time) - 0.5) * 0.012, 1.0);
}`;

export async function mountMuseum(host: HTMLElement, { light, titles, font, still, target, onFind, onHappen, onBeam }: Options) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("sem WebGL 2");
  host.append(canvas);
  let gone = false;
  const painted = await paintWall(titles, light.wall, font, () => host.isConnected);
  if (!painted) throw new Error("saiu antes");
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
  const spots = Object.fromEntries(["sheet", "relief", "glow", "bird", "frame", "beam", "lamp", "perch", "sitter", "time", "steps"].map((name) => [name, gl.getUniformLocation(program, name)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const texture = (unit: number, source: TexImageSource) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  };
  const small = (width: number, height: number) => Object.assign(document.createElement("canvas"), { width, height }).getContext("2d")!;
  const glow = small(WALL.width * GLOW, WALL.height * GLOW);
  const sprite = small(BIRD.size * BIRD.grain, BIRD.size * BIRD.grain);
  texture(0, painted.sheet);
  texture(1, painted.relief);
  texture(2, glow.canvas);
  texture(3, sprite.canvas);
  (["sheet", "relief", "glow", "bird"] as const).forEach((name, unit) => gl.uniform1i(spots[name], unit));
  gl.uniform3fv(spots.lamp, light.lamp);
  gl.uniform2f(spots.sitter, WORKS.sitter.x + 2, WORKS.sitter.y - 200 + 151);

  const museum = createMuseum();
  let level = 0;
  let size = { width: 1, height: 1 };
  const wideOf = () => (size.width / size.height) * WALL.height;
  const resize = () => {
    const scale = Math.min(devicePixelRatio, [1.5, 1, 0.7][level]) * grain();
    canvas.width = Math.round(size.width * scale);
    canvas.height = Math.round(size.height * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(spots.steps, [9, 7, 4][level]);
  };
  const stopSizing = onSize(host, (width, height) => {
    size = { width, height };
    resize();
  });
  // Começa na frente do quadro do meio, com a luz vindo de fora.
  const beam = { x: WORKS.grapes.x - 320, y: 620, power: 0 };
  let camera = WORKS.grapes.x - wideOf() / 2;
  let clock = 0;
  let plate = -1;
  let drawn = "";

  const shine = () => {
    glow.setTransform(1, 0, 0, 1, 0, 0);
    glow.globalCompositeOperation = "source-over";
    glow.fillStyle = "#000";
    glow.fillRect(0, 0, glow.canvas.width, glow.canvas.height);
    glow.setTransform(GLOW, 0, 0, GLOW, 0, 0);
    glow.globalCompositeOperation = "lighter";
    const dot = (x: number, y: number, radius: number, colour: string, part: number) => {
      const made = glow.createRadialGradient(x, y, 0, x, y, radius);
      made.addColorStop(0, `rgb(${colour} / ${part})`);
      made.addColorStop(0.18, `rgb(${colour} / ${part * 0.5})`);
      made.addColorStop(1, `rgb(${colour} / 0)`);
      glow.fillStyle = made;
      glow.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    };
    // Lâmpada do farol e o rastro dela na água.
    const lamp = museum.lamp;
    if (lamp > 0.02) {
      const [x, y] = [WORKS.moons.x - 240 + 396, WORKS.moons.y - 150 + 154];
      const turn = still ? 0.6 : Math.abs(Math.sin(clock * 0.9));
      dot(x, y, 26 + turn * 40, "255 214 130", lamp * (0.5 + turn * 0.45));
      const ray = glow.createLinearGradient(x, y, x - 320, y);
      ray.addColorStop(0, `rgb(255 214 130 / ${lamp * turn * 0.24})`);
      ray.addColorStop(1, "rgb(255 214 130 / 0)");
      glow.fillStyle = ray;
      glow.beginPath();
      glow.moveTo(x, y);
      glow.lineTo(x - 320, y - 44);
      glow.lineTo(x - 320, y + 34);
      glow.fill();
    }
    // A tela das formas guarda a luz: no escuro, as estrelas dela se ligam em uma figura.
    const lit = museum.stars.map((charge, at) => ({ charge, ...starAt(at) }));
    glow.lineWidth = 3.4;
    for (let at = 0; at < STARS; at++) {
      const [a, b] = [lit[at], lit[(at + 5) % STARS]];
      const part = Math.min(a.charge, b.charge);
      if (part > 0.04) {
        glow.strokeStyle = `rgb(120 255 190 / ${part * 0.3})`;
        glow.beginPath();
        glow.moveTo(a.x, a.y);
        glow.lineTo(b.x, b.y);
        glow.stroke();
      }
      if (a.charge > 0.02) dot(a.x, a.y, 20, "150 255 205", a.charge * 0.85);
    }
    // Do pássaro, no escuro, só os olhos.
    const { bird } = museum;
    if (!bird.lit && (still || Math.sin(clock * 1.7) > -0.96)) for (const eye of eyesOf(bird.pose, bird.way)) dot(bird.x + eye.x, bird.y + eye.y, 11, "255 196 110", 0.85);
  };

  const loop = createLoop({
    levels: 3,
    heavy: true,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds) {
      if (gone) return;
      clock += seconds;
      const wide = wideOf();
      const asked = target();
      // Sozinha, a luz passeia devagar até alguém pegar a lanterna.
      const goal = asked ?? { x: WORKS.grapes.x + Math.sin(clock * 0.42 - 1.2) * Math.min(520, wide * 0.4), y: 440 + Math.sin(clock * 0.63) * 70, on: true };
      const ease = 1 - Math.exp(-seconds * (asked ? 16 : 3));
      const before = { ...beam };
      beam.x += (Math.max(0, Math.min(WALL.width, goal.x)) - beam.x) * ease;
      beam.y += (Math.max(30, Math.min(WALL.height - 20, goal.y)) - beam.y) * ease;
      beam.power += ((goal.on ? 1 : 0) - beam.power) * (1 - Math.exp(-seconds * 20));
      onBeam?.(Math.hypot(beam.x - before.x, beam.y - before.y) / 1000 / Math.max(seconds, 0.004));
      // Perto da beira da tela, o olhar acompanha a luz.
      const room = wide * 0.26;
      const wanted = Math.max(0, Math.min(Math.max(0, WALL.width - wide), Math.max(beam.x - wide + room, Math.min(beam.x - room, camera))));
      camera = wide >= WALL.width ? (WALL.width - wide) / 2 : camera + (wanted - camera) * (1 - Math.exp(-seconds * 3.2));

      for (const one of museum.step(seconds, { x: beam.x, y: beam.y, on: beam.power > 0.4 })) {
        if (one.what === "found") onFind(one.id, museum.found.size);
        else {
          const pan = ((one.x - camera) / wide) * 2 - 1;
          onHappen(one, Math.max(-1, Math.min(1, pan)), Math.max(0.15, 1 - Math.max(0, Math.abs(pan) - 1) * 0.7));
        }
      }
      if (plate !== museum.grapes) {
        plate = museum.grapes;
        gl.activeTexture(gl.TEXTURE0);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, Math.round(DISH.x * GRAIN), Math.round(DISH.y * GRAIN), gl.RGBA, gl.UNSIGNED_BYTE, dishWith(painted.dish, museum.grapes));
      }
      const { bird } = museum;
      const key = `${bird.pose}${bird.way}`;
      if (drawn !== key) {
        drawn = key;
        drawBird(sprite, bird.pose, bird.way);
        gl.activeTexture(gl.TEXTURE3);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sprite.canvas);
      }
      shine();
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glow.canvas);
      const flicker = still ? 1 : 1 - Math.max(0, Math.sin(clock * 31) * Math.sin(clock * 7.3) - 0.86) * 0.9;
      gl.uniform3f(spots.frame, camera, wide, 0);
      gl.uniform3f(spots.beam, beam.x, beam.y, beam.power * flicker);
      gl.uniform4f(spots.perch, bird.x - BIRD.size / 2, bird.y - BIRD.size * 0.94, BIRD.size, BIRD.size);
      gl.uniform1f(spots.time, still ? 1 : clock % 300);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  });
  return {
    canvas,
    museum,
    /** Da tela para a parede. */
    wallAt: (x: number, y: number) => ({ x: camera + (x / size.width) * wideOf(), y: (y / size.height) * WALL.height }),
    /** O meio do que se vê agora: é para lá que a mira volta. */
    get middle() {
      return { x: camera + wideOf() / 2, y: 430 };
    },
    get beam() {
      return beam;
    },
    stop() {
      gone = true;
      loop.stop();
      stopSizing();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
export { GRAPES };
export type MuseumView = Awaited<ReturnType<typeof mountMuseum>>;
