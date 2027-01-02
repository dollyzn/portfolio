import { bare, createLoop, grain, onSize } from "../loop";
import { createFluid, LIQUIDS, NATURES, type Fluid, type Hand, type LiquidId } from "./fluid";

/** As cores de um líquido: o fundo, a palavra atrás dele e o corpo, do raso ao fundo. */
export type Ink = { page: string; word: string; thin: string; deep: string; glint: string };
export type Push = { /** Para onde o peso puxa; 1 é o normal. */ weight: { x: number; y: number }; /** Onde está a mão, em pixels, ou vazio. */ hand: { x: number; y: number } | null };

const FILL = 0.42;
/** Alcance de cada partícula no desenho, em células. */
const REACH = 2.3;

const FIELD_VERTEX = `#version 300 es
in vec2 place; in vec2 speed; uniform vec2 box; uniform vec2 spill; uniform float size; out float rush;
void main() { rush = min(1.0, length(speed) * 0.28); gl_Position = vec4((place / box * vec2(2.0, -2.0) + vec2(-1.0, 1.0)) * spill, 0.0, 1.0); gl_PointSize = size; }`;
/** Cada partícula diz para que lado ela está. A média disso dá a distância até a superfície, lisa mesmo com partículas soltas. */
const FIELD_FRAGMENT = `#version 300 es
precision highp float; in float rush; out vec4 sum;
void main() { vec2 from = gl_PointCoord * 2.0 - 1.0; float fall = max(0.0, 1.0 - dot(from, from)); float mass = fall * fall * fall; sum = vec4(from * mass, mass, rush * mass); }`;
const FULL_VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner * 0.5 + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;
/** x: distância até a superfície, positiva dentro. y: agitação. z: dentro ou fora. */
const EDGE_FRAGMENT = `#version 300 es
precision highp float; in vec2 at; uniform sampler2D from; out vec4 edge;
void main() { vec4 sum = texture(from, at); float mass = max(sum.z, 1e-4); float inside = sum.z < 0.02 ? -1.0 : 0.2587 - length(sum.xy / mass); edge = vec4(max(inside, -0.5), sum.w / mass, smoothstep(-0.03, 0.03, inside), 1.0); }`;
const BLUR_FRAGMENT = `#version 300 es
precision highp float; in vec2 at; uniform sampler2D from; uniform vec2 hop; out vec4 mean;
void main() { mean = texture(from, at) * 0.227027; for (int k = 0; k < 2; k++) { vec2 far = hop * (k == 0 ? 1.3846 : 3.2308); mean += (texture(from, at + far) + texture(from, at - far)) * (k == 0 ? 0.316216 : 0.070270); } }`;
const LOOK_FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform sampler2D edge; uniform sampler2D bulk; uniform sampler2D word;
uniform vec2 texel; uniform vec2 wide; uniform float ratio; uniform float time; uniform vec2 up;
uniform vec3 page; uniform vec3 ink; uniform vec3 thin; uniform vec3 deep; uniform vec3 glint; uniform float kind;
vec3 behind(vec2 p) { p = clamp(p, 0.0, 1.0); return texture(word, vec2(p.x, 1.0 - p.y)).rgb; }
vec2 slope(sampler2D from, vec2 step) {
  return vec2(texture(from, at + vec2(step.x, 0.0)).x - texture(from, at - vec2(step.x, 0.0)).x, texture(from, at + vec2(0.0, step.y)).x - texture(from, at - vec2(0.0, step.y)).x);
}
vec2 round2(vec2 step) {
  return vec2(texture(bulk, at + vec2(step.x, 0.0)).z - texture(bulk, at - vec2(step.x, 0.0)).z, texture(bulk, at + vec2(0.0, step.y)).z - texture(bulk, at - vec2(0.0, step.y)).z);
}
// Um estúdio de mentira para o metal refletir: prata claro, um horizonte escuro e o chão com a cor da página.
vec3 studio(vec3 n) {
  float h = n.y + 0.14 * sin(n.x * 3.1 + 0.6) + 0.34;
  vec3 sky = mix(vec3(0.60, 0.63, 0.69), vec3(0.97, 0.98, 1.0), smoothstep(0.12, 0.6, h));
  sky = mix(sky, vec3(0.66, 0.69, 0.76), smoothstep(0.72, 1.15, h));
  vec3 ground = mix(vec3(0.30, 0.29, 0.34), mix(page, vec3(0.82), 0.35), smoothstep(-0.06, -0.7, h));
  vec3 seen = mix(ground, sky, smoothstep(-0.03, 0.08, h));
  seen *= 1.0 - 0.88 * exp(-pow((h + 0.02) * 10.0, 2.0));
  return mix(seen, vec3(1.0), 0.9 * smoothstep(0.1, 0.0, abs(n.x + 0.42 - n.y * 0.25)) * smoothstep(-0.1, 0.4, n.y));
}
void main() {
  vec4 here = texture(edge, at);
  vec3 back = behind(at);
  float soft = max(fwidth(here.x), 0.004);
  float body = smoothstep(-soft, soft, here.x);
  // Sombra curta no fundo, colada na borda: separa o líquido da parede.
  float near = texture(bulk, at + vec2(-0.004, 0.012)).z;
  back *= 1.0 - 0.2 * smoothstep(0.0, 0.7, near) * (1.0 - body);
  if (body <= 0.0) { colour = vec4(back, 1.0); return; }
  float rim = 1.0 - smoothstep(0.0, 0.2, here.x);
  vec2 lip = slope(edge, texel * 1.5);
  vec2 swell = round2(wide);
  float mass = texture(bulk, at).z;
  float depth = smoothstep(0.45, 1.0, mass);
  float top = max(0.0, dot(normalize(-lip + 1e-5), up)) * step(0.0004, length(lip));
  vec3 seen;
  if (kind < 0.5) {
    // Água: quase transparente. O que se vê é a palavra entortando e a linha da superfície.
    vec2 bend = -lip * 0.05 * rim - swell * 0.05;
    bend += 0.0035 * here.y * vec2(sin(at.y * 60.0 + time * 5.0), cos(at.x * 60.0 * ratio + time * 4.0));
    vec3 through = vec3(behind(at + bend * 1.06).r, behind(at + bend).g, behind(at + bend * 0.94).b);
    vec3 tint = mix(thin, deep, clamp(depth * 0.55 + (0.5 - dot(at - 0.5, up)) * 0.55, 0.0, 1.0));
    seen = through * tint + deep * 0.05;
    float web = sin(at.x * ratio * 23.0 + time * 0.9 + sin(at.y * 17.0 - time * 0.7) * 1.7) + sin(at.y * 21.0 - time * 0.8 + sin(at.x * ratio * 15.0 + time * 0.6) * 1.9);
    seen += glint * 0.09 * pow(max(0.0, 1.0 - abs(web) * 0.9), 3.0) * depth;
    seen = mix(seen, glint, rim * (0.16 + 0.74 * pow(top, 3.0)));
    seen = mix(seen, glint, smoothstep(0.34, 0.95, here.y) * (0.22 + 0.5 * rim));
  } else if (kind < 1.5) {
    // Mel: a luz atravessa pouco. Raso é dourado, fundo é âmbar.
    vec3 through = behind(at - swell * 0.05 - lip * 0.03 * rim);
    float thick = clamp(mass * 1.05 - rim * 0.35, 0.0, 1.0);
    vec3 syrup = mix(thin, deep, smoothstep(0.35, 1.0, thick) * (0.62 + 0.38 * (0.5 - dot(at - 0.5, up))));
    seen = mix(through * thin, syrup, 0.45 + 0.42 * thick);
    vec3 n = normalize(vec3(-(swell * 1.5 + lip * 2.2 * rim), 0.55));
    seen += glint * (pow(max(dot(n, normalize(vec3(-0.4, 0.75, 0.75))), 0.0), 26.0) * 0.85 + rim * 0.1);
    seen += thin * 0.24 * pow(max(dot(n, normalize(vec3(0.5, -0.8, 0.5))), 0.0), 4.0);
  } else {
    // Metal: nada atravessa. A forma aparece só pelo que ela reflete.
    vec2 tilt = -(swell * 1.25 + lip * 3.4 * rim);
    vec3 n = normalize(vec3(tilt + 0.05 * here.y * vec2(sin(at.y * 40.0 + time * 3.0), cos(at.x * 40.0 * ratio)), 0.42));
    vec2 flat_ = (at - 0.5) * vec2(0.4, 0.34);
    seen = studio(normalize(vec3(n.xy * 1.35 + flat_, n.z)));
    seen = mix(seen, behind(vec2(at.x, at.y) + n.xy * 0.35) * 0.9, 0.12);
    seen *= mix(1.0, 0.42, pow(rim, 2.0));
  }
  colour = vec4(mix(back, seen, body), 1.0);
}`;

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

type Options = {
  inks: Record<LiquidId, Ink>;
  words: Record<LiquidId, string>;
  liquid: LiquidId;
  font: string;
  still: boolean;
  push(): Push;
  /** A cada quadro, a agitação e a força da última batida. */
  onFlow(energy: number, hit: number): void;
};

export function mountLiquid(host: HTMLElement, { inks, words, liquid, font, still, push, onFlow }: Options) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl || !(gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float"))) throw new Error("sem WebGL 2 com ponto flutuante");
  host.append(canvas);

  const build = (vertex: string, fragment: string) => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.bindAttribLocation(program, 0, vertex === FULL_VERTEX ? "corner" : "place");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? "shader");
    const known = new Map<string, WebGLUniformLocation | null>();
    return {
      program,
      at(name: string) {
        if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name));
        return known.get(name)!;
      },
    };
  };
  const field = build(FIELD_VERTEX, FIELD_FRAGMENT);
  const edge = build(FULL_VERTEX, EDGE_FRAGMENT);
  const blur = build(FULL_VERTEX, BLUR_FRAGMENT);
  const look = build(FULL_VERTEX, LOOK_FRAGMENT);

  const places = gl.createBuffer();
  const speeds = gl.createBuffer();
  const drops = gl.createVertexArray();
  gl.bindVertexArray(drops);
  for (const [name, buffer] of [["place", places], ["speed", speeds]] as const) {
    const slot = gl.getAttribLocation(field.program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, 2, gl.FLOAT, false, 0, 0);
  }
  const screen = gl.createVertexArray();
  gl.bindVertexArray(screen);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  type Sheet = { texture: WebGLTexture; frame: WebGLFramebuffer; w: number; h: number };
  const texture = () => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    return made;
  };
  const sheet = (): Sheet => ({ texture: texture(), frame: gl.createFramebuffer(), w: 0, h: 0 });
  const [sums, sharp, spare, low, lowSpare] = [sheet(), sheet(), sheet(), sheet(), sheet()];
  const wordTexture = texture();
  const paper = document.createElement("canvas");
  const fit = (to: Sheet, w: number, h: number) => {
    Object.assign(to, { w, h });
    gl.bindTexture(gl.TEXTURE_2D, to.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to.texture, 0);
  };

  let kind = liquid;
  let width = 1;
  let height = 1;
  let quality = 0;
  let fluid: Fluid | null = null;

  const print = () => {
    const { page, word: tone } = inks[kind];
    const word = words[kind];
    paper.width = canvas.width;
    paper.height = canvas.height;
    const context = paper.getContext("2d")!;
    context.fillStyle = page;
    context.fillRect(0, 0, paper.width, paper.height);
    context.fillStyle = tone;
    context.textAlign = "center";
    context.textBaseline = "alphabetic";
    context.font = `100px ${font}`;
    const measure = context.measureText(word);
    // Em pé, a palavra deita: assim ela enche a tela dos dois jeitos.
    const upright = paper.height > paper.width * 1.2;
    const [long, short] = upright ? [paper.height, paper.width] : [paper.width, paper.height];
    const tall = measure.actualBoundingBoxAscent;
    const scale = Math.min((long * 0.94) / measure.width, (short * 0.82) / tall);
    context.translate(paper.width / 2, paper.height / 2);
    if (upright) context.rotate(-Math.PI / 2);
    context.scale(scale, scale);
    context.fillText(word, 0, tall / 2);
    context.setTransform(1, 0, 0, 1, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, wordTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
  };

  /** Outra grade ou outro formato: o líquido que já existe é levado para lá. */
  const reshape = () => {
    const next = createFluid({ width: width / height, rows: [64, 48, 36][quality], fill: FILL, nature: NATURES[kind] });
    if (fluid) next.follow(fluid);
    // Sem animação de abertura: já nasce assentado.
    else if (still) for (let at = 0; at < 400; at++) next.step(1 / 60, 0, 1, null, 20);
    fluid = next;
  };
  const resize = () => {
    const ratio = Math.min(devicePixelRatio, [2, 1.5, 1][quality]) * grain();
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    reshape();
    const tall = Math.min(canvas.height, fluid!.rows * (bare() ? 4 : [9, 9, 8][quality]));
    const across = Math.round((tall * width) / height);
    for (const one of [sums, sharp, spare]) fit(one, across, tall);
    for (const one of [low, lowSpare]) fit(one, Math.max(2, Math.round(across / 5)), Math.max(2, Math.round(tall / 5)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    print();
  };
  const stopSizing = onSize(host, (w, h) => {
    [width, height] = [w, h];
    resize();
  });

  const pass = ({ program, at }: ReturnType<typeof build>, to: Sheet | null, from: Sheet, set?: (at: (name: string) => WebGLUniformLocation) => void) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.frame ?? null);
    gl.viewport(0, 0, to?.w ?? canvas.width, to?.h ?? canvas.height);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.uniform1i(at("from"), 0);
    set?.(at);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const smear = (one: Sheet, other: Sheet, far: number) => {
    pass(blur, other, one, (at) => gl.uniform2f(at("hop"), far / one.w, 0));
    pass(blur, one, other, (at) => gl.uniform2f(at("hop"), 0, far / one.h));
  };

  const draw = (now: number, up: { x: number; y: number }) => {
    const water = fluid!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sums.frame);
    gl.viewport(0, 0, sums.w, sums.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(field.program);
    gl.uniform2f(field.at("box"), water.width, 1);
    // As paredes ficam um pouco para fora: atrás delas não há partículas, e o líquido pareceria descolado do vidro.
    gl.uniform2f(field.at("spill"), 1 + (water.size * 1.5) / water.width, 1 + water.size * 1.5);
    gl.uniform1f(field.at("size"), REACH * 2 * (sums.h / water.rows));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(drops);
    gl.bindBuffer(gl.ARRAY_BUFFER, places);
    gl.bufferData(gl.ARRAY_BUFFER, water.place, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, speeds);
    gl.bufferData(gl.ARRAY_BUFFER, water.speed, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, water.count);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(screen);
    pass(edge, sharp, sums);
    smear(sharp, spare, kind === "water" ? 1.6 : 3);
    pass(blur, low, sharp, (at) => gl.uniform2f(at("hop"), 1 / low.w, 1 / low.h));
    smear(low, lowSpare, 1.2);
    smear(low, lowSpare, 2.4);
    if (kind === "metal") smear(low, lowSpare, 2.4);

    pass(look, null, sharp, (at) => {
      gl.uniform1i(at("edge"), 0);
      for (const [unit, name, from] of [[1, "bulk", low.texture], [2, "word", wordTexture]] as const) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, from);
        gl.uniform1i(at(name), unit);
      }
      gl.uniform2f(at("texel"), 1 / sharp.w, 1 / sharp.h);
      gl.uniform2f(at("wide"), 1.5 / low.w, 1.5 / low.h);
      gl.uniform1f(at("ratio"), width / height);
      gl.uniform1f(at("time"), still ? 0 : (now / 1000) % 1000);
      gl.uniform2f(at("up"), up.x, up.y);
      gl.uniform1f(at("kind"), LIQUIDS.indexOf(kind));
      const { page, word: ink, thin, deep, glint } = inks[kind];
      for (const [name, hex] of Object.entries({ page, ink, thin, deep, glint })) gl.uniform3fv(at(name), rgb(hex));
    });
    gl.activeTexture(gl.TEXTURE0);
  };

  let hand: Hand | null = null;
  let drift = { x: 0, y: 0 };
  let up = { x: 0, y: 1 };
  /** Onde a janela do navegador está: arrastar a janela também balança o recipiente. */
  let frame = { x: screenX, y: screenY, dx: 0, dy: 0 };
  const loop = createLoop({
    levels: 3,
    heavy: true,
    onLevel(next) {
      quality = next;
      resize();
    },
    step(seconds, now) {
      if (!fluid || seconds === 0) return;
      const { weight, hand: at } = push();
      let [x, y] = [weight.x, weight.y];
      if (screenX !== frame.x || screenY !== frame.y || frame.dx || frame.dy) {
        const [dx, dy] = [(screenX - frame.x) / height / seconds, (screenY - frame.y) / height / seconds];
        const limit = (value: number) => Math.max(-3, Math.min(3, value));
        x -= limit((dx - frame.dx) / seconds / 13);
        y -= limit((dy - frame.dy) / seconds / 13);
        frame = { x: screenX, y: screenY, dx, dy };
      }
      if (at) {
        const cap = (value: number) => Math.max(-5, Math.min(5, value));
        const [hx, hy] = [at.x / height, at.y / height];
        const follow = 1 - Math.exp(-seconds * 30);
        const speed = hand ? { x: cap((hx - hand.x) / seconds), y: cap((hy - hand.y) / seconds) } : { x: 0, y: 0 };
        drift = { x: drift.x + (speed.x - drift.x) * follow, y: drift.y + (speed.y - drift.y) * follow };
        hand = { x: hx, y: hy, radius: 0.1, dx: drift.x, dy: drift.y };
      } else [hand, drift] = [null, { x: 0, y: 0 }];
      const long = Math.hypot(weight.x, weight.y);
      if (long > 0.15) up = { x: -weight.x / long, y: weight.y / long };
      const before = fluid.momentum();
      const parts = seconds > 1 / 45 ? 2 : 1;
      for (let part = 0; part < parts; part++) fluid.step(seconds / parts, x, y, hand && Math.hypot(hand.dx, hand.dy) > 0.02 ? hand : null, [30, 24, 18][quality]);
      const after = fluid.momentum();
      // Bater na parede é perder movimento de repente, além do que a gravidade dá.
      const { gravity } = NATURES[kind];
      const hit = Math.max(0, Math.hypot(after.x - before.x - x * gravity * seconds, after.y - before.y - y * gravity * seconds) / seconds / gravity - 1.15);
      onFlow(fluid.energy(), hit);
      draw(now, up);
    },
  });

  return {
    canvas,
    paint(next: Record<LiquidId, Ink>) {
      inks = next;
      print();
    },
    become(next: LiquidId) {
      kind = next;
      fluid?.become(NATURES[kind]);
      print();
    },
    /** Despeja de novo, do alto. */
    pour: () => fluid?.pour(),
    jolt: (dx: number, dy: number) => fluid?.jolt(dx, dy),
    stop() {
      loop.stop();
      stopSizing();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
