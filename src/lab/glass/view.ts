import { createLoop, onSize } from "../loop";
import { COLUMNS, createFog, type Fog } from "./fog";
import { boxOf, linesOf, TEXT_Y, type Note, type Point } from "./note";
import { createStreet, type Hour } from "./street";

const VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner * vec2(0.5, -0.5) + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform sampler2D sharp; uniform sampler2D soft; uniform sampler2D marks; uniform sampler2D fog;
uniform vec2 size; uniform vec3 mist; uniform float time; uniform float rain;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
/** Gotas do lado de fora, paradas ou escorrendo: cada uma entorta a rua. */
vec3 drops(vec2 p) {
  vec2 cell = vec2(46.0, 74.0); vec3 out_ = vec3(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float l = float(layer); vec2 c = cell * (layer == 0 ? 1.0 : 0.62); vec2 q = p / c + l * 7.3;
    float lane = floor(q.x); float luck = hash(vec2(lane, l + 2.0));
    q.y -= time * rain * (layer == 0 ? 0.28 * step(0.72, luck) : 0.0) + luck * 11.0;
    vec2 i = floor(q), f = fract(q) - 0.5; float r = hash(i + 3.1);
    vec2 spot = (vec2(r, hash(i + 8.7)) - 0.5) * 0.56; float big = (layer == 0 ? 0.15 : 0.085) * step(layer == 0 ? 0.6 : 0.42, hash(i + 5.5));
    if (big < 0.01) continue;
    vec2 d = (f - spot) * vec2(1.0, c.y / c.x); float inside = smoothstep(big, big * 0.6, length(d));
    out_.xy += d / big * inside; out_.z = max(out_.z, inside);
  }
  return out_;
}
void main() {
  vec2 p = at * size;
  float mark = texture(marks, at).a;
  vec2 e = 1.6 / size;
  vec2 slope = vec2(texture(marks, at + vec2(e.x, 0.0)).a - texture(marks, at - vec2(e.x, 0.0)).a, texture(marks, at + vec2(0.0, e.y)).a - texture(marks, at - vec2(0.0, e.y)).a);
  // O vapor chega em gotinhas: onde há pouco, só alguns pontos embaçam.
  float speck = grain(p * 0.9) * 0.55 + grain(p * 0.23) * 0.3 + hash(floor(p * 0.8)) * 0.15;
  float wet = texture(fog, at).r;
  float veil = smoothstep(speck * 0.55, speck * 0.55 + 0.42, wet);
  float shown = veil * (1.0 - mark);
  vec3 drop = drops(p);
  vec2 bend = drop.xy * 0.05 * vec2(size.y / size.x, 1.0) - slope * 0.02;
  vec3 street = texture(sharp, at + bend).rgb * (1.0 + drop.z * 0.18);
  // Chuva que cai: riscos finos, quase nada.
  float streak = smoothstep(0.965, 1.0, grain(vec2(p.x * 0.5 + p.y * 0.05, p.y * 0.012 + time * 7.0 * rain))) * 0.16 * rain;
  street += streak;
  // A rua através do vapor: nove leituras, para a mancha não mostrar os quadradinhos.
  vec3 milk = vec3(0.0); vec2 w = 0.9 / vec2(textureSize(soft, 0));
  for (int i = 0; i < 9; i++) milk += texture(soft, at + (vec2(float(i % 3), float(i / 3)) - 1.0) * w).rgb / 9.0;
  float light = dot(milk, vec3(0.3, 0.59, 0.11));
  vec3 cloud = mix(milk, mist, 0.56) + light * 0.06 + (speck - 0.5) * 0.045;
  vec3 seen = mix(street, cloud, shown);
  // A água empurrada pelo dedo se junta na beirada: clara de um lado, escura do outro.
  float rim = veil * smoothstep(0.06, 0.5, length(slope));
  seen += rim * clamp(dot(normalize(slope + 1e-5), vec2(0.5, 0.86)), -1.0, 1.0) * 0.13;
  // No vidro limpo, o bilhete é só uma sombra de gordura, para quem procura.
  seen += mark * (1.0 - veil) * 0.018;
  vec2 v = at - 0.5; seen *= 1.0 - dot(v, v) * 0.42;
  colour = vec4(seen, 1.0);
}`;

type Options = {
  hour: Hour;
  font: string;
  still: boolean;
  /** O espaço livre, em pixels. */
  space(): { top: number; bottom: number };
  /** De onde vem o ar quente agora: um ponto da tela e a força, de 0 a 1. */
  air(seconds: number): { x: number; y: number; force: number; wide: boolean } | null;
  /** O quanto do bilhete está à vista, de 0 a 1. */
  onSeen(part: number): void;
};

/** A largura do dedo, nas medidas do bilhete. */
const FINGER = 30;
const SIZE = { fine: 1400, coarse: 900 };

export function mountGlass(host: HTMLElement, { hour, font, still, space, air, onSeen }: Options) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) throw new Error("webgl2");
  const street = createStreet(hour);
  const sheet = document.createElement("canvas");
  const ink = sheet.getContext("2d")!;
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
  gl.enableVertexAttribArray(gl.getAttribLocation(program, "corner"));
  gl.vertexAttribPointer(gl.getAttribLocation(program, "corner"), 2, gl.FLOAT, false, 0, 0);
  const spot = (name: string) => gl.getUniformLocation(program, name);
  const textures = ["sharp", "soft", "marks", "fog"].map((name, at) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + at);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.uniform1i(spot(name), at);
    return texture;
  });
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const places = { size: spot("size"), mist: spot("mist"), time: spot("time"), rain: spot("rain") };
  let colours = hour;
  let [width, height] = [1, 1];
  let level = 0;
  let fog: Fog = createFog(2);
  let writing = true;
  let note: Note = { text: "", strokes: [] };
  /** Do bilhete para a tela: quantos pixels vale uma medida, e onde fica o meio. */
  let fit = { scale: 1, x: 0, y: 0 };
  let dirty = true;
  let clock = 0;
  let painted = -1;
  let checked = 0;
  let known = "";
  /** As gotas que escorrem do fim de um traço enquanto se escreve. */
  let runs: { x: number; y: number; to: number; pace: number; wide: number }[] = [];
  /** O traço que ainda está debaixo do dedo. */
  let tracing: readonly Point[] | null = null;

  const settle = () => {
    const { top, bottom } = space();
    const tall = Math.max(160, bottom - top);
    const unit = Math.min(width, tall * 1.25) / 1000;
    fit = { scale: unit, x: width / 2, y: top + tall / 2 };
    if (!writing) {
      // O bilhete veio de outra tela: encolhe e se ajeita no meio desta.
      const box = boxOf(note);
      const scale = Math.min(unit * 1.15, (width * 0.9) / (box.width + FINGER * 2), (tall * 0.94) / (box.height + FINGER * 2));
      fit = { scale, x: width / 2 - box.x * scale, y: top + tall / 2 - box.y * scale };
    }
    dirty = true;
  };
  const onScreen = ({ x, y }: Point) => ({ x: fit.x + x * fit.scale, y: fit.y + y * fit.scale });
  const inkOn = () => {
    const sharp = sheet.width / width;
    ink.setTransform(sharp, 0, 0, sharp, 0, 0);
    ink.lineCap = ink.lineJoin = "round";
    ink.strokeStyle = ink.fillStyle = "#000";
  };
  /** Onde a água se junta e escorre: no ponto mais baixo de cada traço longo, sempre igual. */
  const runOf = (stroke: readonly Point[]) => {
    const low = stroke.reduce((best, point) => (point.y > best.y ? point : best), stroke[0]);
    const luck = Math.abs(Math.sin(low.x * 12.9 + low.y * 78.2));
    return luck < 0.45 || stroke.length < 4 ? null : { x: low.x, y: low.y, to: low.y + 50 + luck * 150, wide: 9 + luck * 6, pace: 36 + luck * 50 };
  };
  const drawRun = ({ x, y, wide }: { x: number; y: number; wide: number }, to: number) => {
    const [a, b] = [onScreen({ x, y }), onScreen({ x, y: to })];
    ink.lineWidth = wide * fit.scale;
    ink.beginPath();
    ink.moveTo(a.x, a.y);
    ink.lineTo(b.x, b.y);
    ink.stroke();
    ink.beginPath();
    ink.ellipse(b.x, b.y, wide * 0.75 * fit.scale, wide * 1.1 * fit.scale, 0, 0, 7);
    ink.fill();
  };
  const drawStroke = (stroke: readonly Point[], from = 0) => {
    ink.lineWidth = FINGER * fit.scale;
    ink.beginPath();
    const points = stroke.slice(Math.max(0, from - 1)).map(onScreen);
    ink.moveTo(points[0].x, points[0].y);
    if (points.length < 2) ink.lineTo(points[0].x + 0.1, points[0].y);
    /** Para onde a curva aponta em cada ponto. Em um canto fechado, para lugar nenhum: o canto fica. */
    const leanAt = (at: number) => {
      const [before, here, after] = [points[at - 1], points[at], points[at + 1]];
      if (!before || !after) return { x: 0, y: 0 };
      const [ax, ay, bx, by] = [here.x - before.x, here.y - before.y, after.x - here.x, after.y - here.y];
      const sharp = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1) < 0.25;
      const long = Math.hypot(ax + bx, ay + by) || 1;
      return sharp ? { x: 0, y: 0 } : { x: (ax + bx) / long, y: (ay + by) / long };
    };
    for (let at = 1; at < points.length; at++) {
      const [a, b] = [points[at - 1], points[at]];
      const third = Math.hypot(b.x - a.x, b.y - a.y) / 3;
      const [one, two] = [leanAt(at - 1), leanAt(at)];
      if (from) ink.lineTo(b.x, b.y);
      else ink.bezierCurveTo(a.x + one.x * third, a.y + one.y * third, b.x - two.x * third, b.y - two.y * third, b.x, b.y);
    }
    ink.stroke();
  };
  const redraw = () => {
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.clearRect(0, 0, sheet.width, sheet.height);
    inkOn();
    if (note.text) {
      const { size, lines } = linesOf(note.text);
      ink.font = `${size * fit.scale}px ${font}`;
      ink.textAlign = "center";
      ink.textBaseline = "middle";
      lines.forEach((line, at) => {
        const { x, y } = onScreen({ x: 0, y: TEXT_Y + (at - (lines.length - 1) / 2) * size });
        ink.fillText(line, x, y);
      });
    }
    for (const stroke of note.strokes) {
      drawStroke(stroke);
      const run = runOf(stroke);
      // Quem ainda escorre aparece até onde chegou: um toque em outro canto não corta o caminho dele.
      if (run) drawRun(run, runs.find((one) => one.x === run.x && one.to === run.to)?.y ?? run.to);
    }
    if (tracing?.length) drawStroke(tracing);
    dirty = false;
  };
  const upload = (at: number, source: HTMLCanvasElement) => {
    gl.activeTexture(gl.TEXTURE0 + at);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  };
  const resize = () => {
    const most = matchMedia("(pointer: coarse)").matches ? SIZE.coarse : SIZE.fine;
    const sharp = Math.min(Math.min(2, devicePixelRatio), most / Math.max(width, height)) * [1, 0.7, 0.5][level];
    canvas.width = sheet.width = Math.round(width * sharp);
    canvas.height = sheet.height = Math.round(height * sharp);
    gl.viewport(0, 0, canvas.width, canvas.height);
    settle();
  };
  const unsize = onSize(host, (wide, high) => {
    [width, height] = [wide, high];
    fog = createFog(Math.max(8, Math.round((COLUMNS * high) / wide)));
    fog.fill(writing ? 0.97 : 0);
    street.size(wide, high);
    painted = -1;
    resize();
  });

  const loop = createLoop({
    levels: 3,
    onLevel() {
      level = Math.min(2, level + 1);
      resize();
    },
    step(seconds) {
      clock += seconds;
      if (clock - checked > 0.4) {
        checked = clock;
        const { top, bottom } = space();
        const key = `${Math.round(top)} ${Math.round(bottom)}`;
        // Com alguém escrevendo, o bilhete não pode andar debaixo do dedo.
        if (key !== known && !note.strokes.length) settle();
        known = key;
      }
      if (runs.length) {
        for (const run of runs) run.y = Math.min(run.to, run.y + run.pace * seconds);
        runs = runs.filter((run) => run.y < run.to);
        dirty = true;
      }
      if (dirty) {
        redraw();
        upload(2, sheet);
      }
      const wind = air(seconds);
      if (wind) fog.breathe(wind.x / width, wind.y / height, wind.wide ? 0.34 + wind.force * 0.5 : Math.max(0.13, 110 / width), wind.force * seconds * (wind.wide ? 2.6 : 5));
      if (writing) {
        // Quem escreve tem o vidro sempre embaçado.
        fog.breathe(0.5, 0.5, 3, seconds * 2);
        fog.step(seconds, 40);
      } else {
        fog.step(seconds, 15);
        const points = note.strokes.flat();
        const { lines, size } = linesOf(note.text);
        if (note.text) for (let at = 0; at < 9; at++) points.push({ x: ((at - 4) / 4) * Math.max(...lines.map((line) => line.length)) * size * 0.2, y: TEXT_Y });
        const step = Math.max(1, Math.floor(points.length / 60));
        let [sum, count] = [0, 0];
        for (let at = 0; at < points.length; at += step) {
          const { x, y } = onScreen(points[at]);
          sum += fog.at(x / width, y / height) > 0.45 ? 1 : 0;
          count++;
        }
        onSeen(count ? sum / count : 0);
      }
      // A rua anda devagar: redesenhar oito vezes por segundo basta.
      if (painted < 0 || (!still && clock - painted > 0.12)) {
        painted = clock;
        street.draw(still ? 4 : clock);
        upload(0, street.sharp);
        upload(1, street.soft);
      }
      gl.activeTexture(gl.TEXTURE3);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, COLUMNS, fog.rows, 0, gl.RED, gl.UNSIGNED_BYTE, fog.bytes);
      gl.uniform2f(places.size, width, height);
      gl.uniform3fv(places.mist, colours.mist);
      gl.uniform1f(places.time, still ? 3 : clock);
      gl.uniform1f(places.rain, still ? 0 : 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  });

  return {
    paint(next: Hour) {
      colours = next;
      street.paint(next);
      painted = -1;
    },
    /** Escrever, com o vidro embaçado, ou ler, com ele limpo. */
    show(next: Note, mode: "write" | "read") {
      writing = mode === "write";
      note = next;
      runs = [];
      tracing = null;
      fog.fill(writing ? 0.97 : 0);
      settle();
    },
    /** O texto digitado mudou. */
    word(text: string) {
      note = { ...note, text };
      dirty = true;
    },
    /** De um ponto da tela para as medidas do bilhete. */
    toNote: (x: number, y: number): Point => ({ x: (x - fit.x) / fit.scale, y: (y - fit.y) / fit.scale }),
    /** O traço que está sendo feito: só a ponta nova é desenhada. */
    trace(stroke: readonly Point[], from: number) {
      tracing = stroke;
      inkOn();
      drawStroke(stroke, from);
      upload(2, sheet);
    },
    finish(strokes: Point[][]) {
      tracing = null;
      const run = still ? null : runOf(strokes[strokes.length - 1]);
      if (run) runs.push(run);
      note = { ...note, strokes };
      dirty = true;
    },
    /** Traços que se desenham sozinhos, sem serem de ninguém. */
    sketch(strokes: Point[][]) {
      note = { ...note, strokes };
      dirty = true;
    },
    clear() {
      runs = [];
      tracing = null;
      note = { text: note.text, strokes: [] };
      dirty = true;
    },
    stop() {
      loop.stop();
      unsize();
      textures.forEach((texture) => gl.deleteTexture(texture));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
export type GlassView = ReturnType<typeof mountGlass>;
