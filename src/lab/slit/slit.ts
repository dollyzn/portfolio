import { createLoop, onSize } from "../loop";
import { createReel, LONG, RATE, WAYS, type Way } from "./delay";
import { drawDancer, SIZE, type Stage } from "./dancer";

const VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = vec2(corner.x, -corner.y) * 0.5 + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 at; out vec4 colour;
uniform sampler2DArray reel; uniform int head; uniform int size; uniform float filled; uniform float span; uniform vec3 way; uniform vec2 crop; uniform float mirror;
// Com inteiros: em algumas placas o resto quebrado de 120 por 120 dá 120.
float drawer(float back) { return float((head - int(back) + size) % size); }
void main() {
  float late = dot(way, vec3(at.y, at.x, min(1.0, length(at - 0.5) / 0.70710678)));
  float back = min(late * span, filled - 1.0);
  vec2 from = (at - 0.5) * crop + 0.5;
  if (mirror > 0.5) from.x = 1.0 - from.x;
  // Entre um quadro e outro, mistura: sem isso a imagem sai em degraus.
  float older = floor(back);
  float part = back - older;
  vec3 one = texture(reel, vec3(from, drawer(older))).rgb;
  vec3 two = texture(reel, vec3(from, drawer(min(older + 1.0, filled - 1.0)))).rgb;
  colour = vec4(mix(one, two, part), 1.0);
}`;

export type Source = { draw: HTMLVideoElement; mirror: boolean };
type Options = { stage: Stage; still: boolean; /** Onde está o cursor na largura, de -1 a 1, ou vazio. */ lean(): number | null };

/** Guarda os últimos segundos na placa de vídeo e monta cada faixa da tela com um instante diferente. */
export function mountSlit(host: HTMLElement, { stage, still, lean }: Options) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("sem WebGL 2");
  host.append(canvas);
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? "shader");
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const spots = { head: at("head"), size: at("size"), filled: at("filled"), span: at("span"), way: at("way"), crop: at("crop"), mirror: at("mirror") };

  const small = document.createElement("canvas");
  const paint = small.getContext("2d")!;
  let colours = stage;
  let source: Source | null = null;
  let texture: WebGLTexture | null = null;
  let level = 0;
  let width = 1;
  let height = 1;
  let reel = createReel(1);
  let [w, h] = [0, 0];
  let due = 0;

  /** Uma gaveta por quadro. Celular guarda menor: a memória da placa é a mesma do aparelho. */
  const shelve = () => {
    const long = Math.min([512, 400, 288][level], matchMedia("(pointer: coarse)").matches ? 400 : 512);
    const [sw, sh] = source ? [source.draw.videoWidth || 4, source.draw.videoHeight || 3] : width > height ? [SIZE.width, SIZE.height] : [SIZE.height * 0.8, SIZE.width];
    const fit = long / Math.max(sw, sh);
    [w, h] = [Math.round((sw * fit) / 4) * 4, Math.round(sh * fit)];
    [small.width, small.height] = [w, h];
    reel = createReel(LONG * RATE);
    due = 0;
    if (texture) gl.deleteTexture(texture);
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, w, h, reel.size);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, key, value);
  };
  const resize = () => {
    const ratio = Math.min(devicePixelRatio, [2, 1.5, 1][level]);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  };
  const stopSizing = onSize(host, (nextWidth, nextHeight) => {
    const turned = width > height !== nextWidth > nextHeight || !w;
    [width, height] = [nextWidth, nextHeight];
    resize();
    if (turned && !source) shelve();
  });

  let way: Way = "down";
  let blend = [1, 0, 0];
  let span = 1;
  let turn = 0.6;
  let place = 0;

  const keep = () => {
    if (!source) drawDancer(paint, colours, turn, place, w, h);
    else paint.drawImage(source.draw, 0, 0, w, h);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, reel.push(), w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, small);
  };
  /** Outra fila, já com um quadro: assim nenhuma foto sai preta. */
  const restart = () => {
    if (!width || !w) return;
    shelve();
    keep();
  };
  const draw = (wide: number, tall: number) => {
    gl.viewport(0, 0, wide, tall);
    gl.uniform1i(spots.head, Math.max(0, reel.head));
    gl.uniform1i(spots.size, reel.size);
    gl.uniform1f(spots.filled, Math.max(1, reel.filled));
    gl.uniform1f(spots.span, (reel.size - 1) * span);
    gl.uniform3f(spots.way, blend[0], blend[1], blend[2]);
    const [stageRatio, ratio] = [wide / tall, w / h];
    gl.uniform2f(spots.crop, stageRatio > ratio ? 1 : stageRatio / ratio, stageRatio > ratio ? ratio / stageRatio : 1);
    gl.uniform1f(spots.mirror, source?.mirror ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = next;
      resize();
      restart();
    },
    step(seconds) {
      const wanted = lean();
      if (!source) {
        if (!still) turn += seconds * 1.7;
        else if (wanted !== null) turn += Math.abs((wanted * 150 - place) * 0.0009);
        const idle = still ? 0 : Math.sin(turn * 0.37) * 60;
        place += ((wanted === null ? idle : wanted * 190) - place) * (1 - Math.exp(-seconds * 9));
      }
      const target = WAYS.map((one) => Number(one === way));
      blend = blend.map((value, index) => value + (target[index] - value) * (1 - Math.exp(-seconds * 7)));
      due -= seconds;
      // Sem gravar mais rápido que a câmera: os segundos guardados são sempre os mesmos.
      while (due <= 0) {
        keep();
        due = Math.max(due + 1 / RATE, -1 / RATE);
      }
      draw(canvas.width, canvas.height);
    },
  });

  return {
    canvas,
    paint(next: Stage) {
      colours = next;
    },
    show(next: Source | null) {
      source = next;
      restart();
    },
    turn(next: Way) {
      way = next;
      if (still) blend = WAYS.map((one) => Number(one === way));
    },
    /** De 0 a 1, quanto do que está guardado cabe na tela. */
    stretch(next: number) {
      span = next;
    },
    /** Uma cópia do que está na tela agora. */
    photo() {
      const copy = document.createElement("canvas");
      [copy.width, copy.height] = [canvas.width, canvas.height];
      draw(canvas.width, canvas.height);
      copy.getContext("2d")!.drawImage(canvas, 0, 0);
      return copy;
    },
    stop() {
      loop.stop();
      stopSizing();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
