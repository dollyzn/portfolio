import { createLoop, onSize } from "../loop";
import { createFluid, type Fluid, type Paddle } from "./fluid";

export type Ink = { page: string; word: string; deep: string; bright: string; foam: string };
export type Push = { /** Para onde a gravidade puxa, de -1 a 1. */ gravity: { x: number; y: number }; /** Onde está a mão, em pixels, ou vazio. */ hand: { x: number; y: number } | null };

/** Alturas da tela por segundo ao quadrado. Menos que isto parece gelatina, mais, parece água de brinquedo. */
const G = 3.1;
const FILL = 0.44;
const ROWS = 46;

const FIELD_VERTEX = `#version 300 es
in vec2 place; in vec2 speed; uniform vec2 box; uniform vec2 spill; uniform float size; out vec2 rush;
void main() { rush = speed; gl_Position = vec4((place / box * vec2(2.0, -2.0) + vec2(-1.0, 1.0)) * spill, 0.0, 1.0); gl_PointSize = size; }`;
/** Cada partícula é uma mancha macia. Somadas, viram uma superfície só. */
const FIELD_FRAGMENT = `#version 300 es
precision highp float; in vec2 rush; uniform float gain; out vec4 dye;
void main() { vec2 from = gl_PointCoord * 2.0 - 1.0; float fall = max(0.0, 1.0 - dot(from, from)); float mass = fall * fall * gain; dye = vec4(mass, min(1.0, length(rush) * 0.42) * mass, 0.0, 1.0); }`;
const FULL_VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner * 0.5 + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;
const LIQUID_FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; uniform sampler2D field; uniform sampler2D word; uniform vec2 pixel; uniform vec3 deep; uniform vec3 bright; uniform vec3 foam; uniform float level; out vec4 colour;
float mass(vec2 p) { return texture(field, p).r; }
void main() {
  vec4 here = texture(field, at);
  vec2 far = pixel * 2.5;
  vec2 slope = vec2(mass(at + vec2(far.x, 0.0)) - mass(at - vec2(far.x, 0.0)), mass(at + vec2(0.0, far.y)) - mass(at - vec2(0.0, far.y)));
  float body = smoothstep(level * 0.86, level * 1.06, here.r);
  vec3 behind = texture(word, vec2(at.x, 1.0 - at.y)).rgb;
  if (body <= 0.0) { colour = vec4(behind, 1.0); return; }
  float edge = 1.0 - smoothstep(level, level * 2.1, here.r);
  vec3 normal = normalize(vec3(-slope * (1.0 + edge * 2.6) / level * 0.7, 1.0));
  // Através do líquido, a palavra entorta como em um copo.
  vec2 bent = at + normal.xy * vec2(0.05, 0.066) * mix(0.16, 1.0, edge) + vec2(0.0, 0.012);
  vec3 through = texture(word, vec2(bent.x, 1.0 - bent.y)).rgb;
  float rush = clamp(here.g / max(here.r, 0.001), 0.0, 1.0);
  vec3 ink = mix(deep, bright, clamp(rush * 1.15 + edge * 0.42 + at.y * 0.2, 0.0, 1.0));
  vec3 mixed = mix(through * ink * 1.12, ink, 0.66);
  mixed = mix(mixed, foam, smoothstep(0.42, 1.0, rush) * 0.6);
  vec3 light = normalize(vec3(-0.45, 0.7, 0.62));
  float shine = pow(max(dot(normal, light), 0.0), 34.0);
  mixed += shine * 0.75 * edge + pow(edge, 3.0) * 0.12;
  mixed *= 1.0 - smoothstep(level * 1.02, level * 0.9, here.r) * 0.35;
  colour = vec4(mix(behind, mixed, body), 1.0);
}`;

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

type Options = { ink: Ink; word: string; font: string; still: boolean; push(): Push; /** A cada quadro, a agitação do líquido. */ onFlow(energy: number): void };

export function mountLiquid(host: HTMLElement, { ink, word, font, still, push, onFlow }: Options) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("sem WebGL 2");
  host.append(canvas);
  // Sem textura de ponto flutuante, a soma das manchas satura: a borda fica um pouco mais dura, e só.
  const fine = Boolean(gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float"));
  const level = fine ? 0.62 : 0.34;

  const build = (vertex: string, fragment: string) => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? "shader");
    return { program, at: (name: string) => gl.getUniformLocation(program, name) };
  };
  const field = build(FIELD_VERTEX, FIELD_FRAGMENT);
  const liquid = build(FULL_VERTEX, LIQUID_FRAGMENT);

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
  gl.enableVertexAttribArray(gl.getAttribLocation(liquid.program, "corner"));
  gl.vertexAttribPointer(gl.getAttribLocation(liquid.program, "corner"), 2, gl.FLOAT, false, 0, 0);

  const texture = () => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    return made;
  };
  const fieldTexture = texture();
  const wordTexture = texture();
  const frame = gl.createFramebuffer();
  const paper = document.createElement("canvas");

  let paint = ink;
  let width = 1;
  let height = 1;
  let quality = 0;
  let small = [1, 1];
  let fluid: Fluid | null = null;
  let size = 1;

  const print = () => {
    paper.width = canvas.width;
    paper.height = canvas.height;
    const context = paper.getContext("2d")!;
    context.fillStyle = paint.page;
    context.fillRect(0, 0, paper.width, paper.height);
    context.fillStyle = paint.word;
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

  const resize = () => {
    const ratio = Math.min(devicePixelRatio, [2, 1.5, 1][quality]);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const scale = Math.min(1, [560, 460, 340][quality] / Math.max(width, height) / ratio) * 1;
    small = [Math.max(2, Math.round(canvas.width * scale)), Math.max(2, Math.round(canvas.height * scale))];
    gl.bindTexture(gl.TEXTURE_2D, fieldTexture);
    if (fine) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, small[0], small[1], 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, small[0], small[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fieldTexture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (fluid) size = fluid.radius * small[1] * 7.6;
    print();
  };
  const stopSizing = onSize(host, (w, h) => {
    const reshaped = !fluid || Math.abs(fluid.width - w / h) > 0.01;
    [width, height] = [w, h];
    if (reshaped) {
      fluid = createFluid({ width: w / h, rows: ROWS, fill: FILL });
      // Sem animação de abertura: já nasce assentado.
      if (still) for (let at = 0; at < 150; at++) fluid.step(1 / 60, 0, G, null, 20);
    }
    resize();
  });

  const draw = () => {
    const water = fluid!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, small[0], small[1]);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(field.program);
    gl.uniform2f(field.at("box"), water.width, 1);
    // As paredes ficam um pouco para fora: na borda há menos partículas, e o líquido pareceria descolado do vidro.
    gl.uniform2f(field.at("spill"), 1 + (water.radius * 5) / water.width, 1 + water.radius * 5);
    gl.uniform1f(field.at("size"), size);
    gl.uniform1f(field.at("gain"), fine ? 0.34 : 0.19);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(drops);
    gl.bindBuffer(gl.ARRAY_BUFFER, places);
    gl.bufferData(gl.ARRAY_BUFFER, water.place, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, speeds);
    gl.bufferData(gl.ARRAY_BUFFER, water.speed, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, water.count);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(liquid.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fieldTexture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, wordTexture);
    gl.uniform1i(liquid.at("field"), 0);
    gl.uniform1i(liquid.at("word"), 1);
    gl.uniform2f(liquid.at("pixel"), 1 / small[0], 1 / small[1]);
    gl.uniform1f(liquid.at("level"), level);
    for (const name of ["deep", "bright", "foam"] as const) gl.uniform3fv(liquid.at(name), rgb(paint[name]));
    gl.bindVertexArray(screen);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  };

  let paddle: Paddle | null = null;
  /** Onde a janela do navegador está: arrastar a janela também balança o recipiente. */
  let window0 = { x: screenX, y: screenY, dx: 0, dy: 0 };
  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      quality = next;
      resize();
    },
    step(seconds) {
      if (!fluid || seconds === 0) return;
      const { gravity, hand } = push();
      const inertia = { x: 0, y: 0 };
      if (screenX !== window0.x || screenY !== window0.y || window0.dx || window0.dy) {
        const [dx, dy] = [(screenX - window0.x) / height / seconds, (screenY - window0.y) / height / seconds];
        const limit = (value: number) => Math.max(-22, Math.min(22, value));
        inertia.x = -limit((dx - window0.dx) / seconds);
        inertia.y = -limit((dy - window0.dy) / seconds);
        window0 = { x: screenX, y: screenY, dx, dy };
      }
      const turns = [34, 26, 18][quality];
      const parts = seconds > 1 / 55 ? 2 : 1;
      const slice = seconds / parts;
      if (hand) {
        const [x, y] = [hand.x / height, hand.y / height];
        const cap = (value: number) => Math.max(-4, Math.min(4, value));
        paddle = { x, y, radius: 0.075, dx: paddle ? cap((x - paddle.x) / seconds) : 0, dy: paddle ? cap((y - paddle.y) / seconds) : 0 };
      } else paddle = null;
      for (let part = 0; part < parts; part++) fluid.step(slice, gravity.x * G + inertia.x, gravity.y * G + inertia.y, paddle, turns);
      onFlow(fluid.energy());
      draw();
    },
  });

  return {
    canvas,
    paint(next: Ink) {
      paint = next;
      print();
    },
    jolt: (force: number) => fluid?.jolt(force),
    stop() {
      loop.stop();
      stopSizing();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
