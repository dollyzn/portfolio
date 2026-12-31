import { createLoop, onSize } from "../loop";
import { bodyOf, drawFish, drawLily, follow, type Body, type Greens } from "./koi";
import { awake, contains, covers, createShoal, invite, leaderOf, liliesIn, pack, SHOAL, swim, unpack, viewOf, type Fish, type Peer, type Point, type Rect } from "./pond";

export type Water = { deep: string; shallow: string; stone: string; light: string; shade: string; paper: string; greens: Greens };
/** O que a página conta ao lado do lago. */
export type Census = { here: number; there: number; windows: number; covered: boolean };

const RIPPLES = 14;
const PLIP = 26;
/** Mexeu mais que isto, foi para arrastar. */
const DRAG = 6;
const CHANNEL = "nsantos:lab-lago";

type Ripple = Point & { since: number; force: number };
type Note =
  | { kind: "here"; id: string; born: number; rect: Rect }
  | { kind: "bye"; id: string }
  | { kind: "pond"; id: string; shoal: number[][]; food: Point[] }
  | ({ kind: "drop"; food: boolean } & Point);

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

type Options = {
  water: Water;
  still: boolean;
  panes: boolean;
  /** O que sobra da página para as duas janelas de mentira, longe do topo e dos textos. */
  room(): { top: number; bottom: number };
  onCensus(census: Census): void;
  /** Um peixe entrou (ou saiu) desta janela. */
  onCross(into: boolean): void;
  onDrop(): void;
};

export function mountLake(host: HTMLElement, { water, still, panes, room, onCensus, onCross, onDrop }: Options) {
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
      begin(scale: number) {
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

  const me = { id: crypto.randomUUID(), born: Date.now() };
  const channel = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;
  const say = (note: Note) => !split && channel?.postMessage(note);
  let peers: Peer[] = [];
  let measured: Point | null = null;
  let split = panes;
  let view: Rect = { x: 0, y: 0, width: 1, height: 1 };
  let frames: Rect[] = [];
  let shoal: Fish[] = [];
  let bodies: Body[] = [];
  let inside: boolean[] = [];
  let food: Point[] = [];
  let drops: Ripple[] = [];
  let level = 0;
  let planted = "";
  let told = 0;
  let before = 0;
  let census = "";
  let colours = water;

  const paint = (next: Water) => {
    colours = next;
    planted = "";
    for (const name of ["deep", "shallow", "stone", "light", "paper"] as const) gl.uniform3fv(spots[name], rgb(next[name]));
  };
  paint(water);

  const scale = () => Math.min(devicePixelRatio, [2, 1.25, 0.8][level]);
  const resize = () => {
    for (const target of [canvas, swimmers.paint.canvas, garden.paint.canvas]) {
      target.width = Math.round(view.width * scale());
      target.height = Math.round(view.height * scale());
    }
    planted = "";
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(spots.view, view.width, view.height);
  };
  const setFrames = () => {
    const { top, bottom } = room();
    const tall = Math.max(180, view.height - top - bottom);
    const wide = view.width - 32;
    frames =
      view.width < 640
        ? [{ x: 16, y: top, width: wide * 0.66, height: tall * 0.45 }, { x: 16 + wide * 0.34, y: top + tall * 0.55, width: wide * 0.66, height: tall * 0.45 }]
        : [{ x: view.width * 0.08, y: top + tall * 0.02, width: view.width * 0.36, height: tall * 0.78 }, { x: view.width * 0.55, y: top + tall * 0.2, width: view.width * 0.36, height: tall * 0.78 }];
  };
  const place = () => {
    const before = view;
    view = split ? { x: 0, y: 0, width: host.clientWidth, height: host.clientHeight } : { ...viewOf(window, measured), width: host.clientWidth, height: host.clientHeight };
    return before.x !== view.x || before.y !== view.y || before.width !== view.width || before.height !== view.height;
  };
  const rects = () => (split ? frames : [view, ...peers.map(({ rect }) => rect)]);
  const settle = () => {
    shoal = createShoal(rects(), Math.random, view.width < 640 && split ? 8 : SHOAL);
    bodies = shoal.map(bodyOf);
    inside = [];
  };
  const stopSizing = onSize(host, () => {
    place();
    resize();
    if (split) {
      setFrames();
      settle();
    }
  });

  const here = () => !document.hidden && say({ kind: "here", ...me, rect: view });
  const ripple = (point: Point, force: number) => {
    drops.push({ ...point, since: performance.now(), force: still ? force * 0.4 : force });
    drops = drops.slice(-RIPPLES);
  };
  const leading = () => leaderOf([{ ...me, rect: view, seen: 0 }, ...peers])?.id === me.id;
  const drop = (point: Point, crumb: boolean) => {
    ripple(point, crumb ? 1 : 0.6);
    if (crumb && food.length < PLIP) food.push(point);
  };

  if (channel) {
    channel.onmessage = ({ data }: MessageEvent<Note>) => {
      if (split) return;
      const now = performance.now();
      if (data.kind === "bye") peers = peers.filter(({ id }) => id !== data.id);
      if (data.kind === "drop") drop({ x: data.x, y: data.y }, data.food);
      if (data.kind === "here") {
        const known = peers.find(({ id }) => id === data.id);
        if (known) Object.assign(known, { rect: data.rect, seen: now });
        else {
          peers.push({ id: data.id, born: data.born, rect: data.rect, seen: now });
          here();
          if (leading() && shoal.length) {
            // Janela nova: alguns peixes vão conhecer, e uma onda avisa que o lago é o mesmo.
            invite(shoal, data.rect, 4, Math.random);
            const middle = { x: data.rect.x + data.rect.width / 2, y: data.rect.y + data.rect.height / 2 };
            say({ kind: "drop", ...middle, food: false });
            drop(middle, false);
          }
        }
      }
      if (data.kind === "pond" && (document.hidden || !leading())) {
        const next = unpack(data.shoal);
        // Entre um recado e outro o peixe segue sozinho: a correção vem aos poucos.
        if (shoal.length === next.length)
          next.forEach((fish, at) => {
            const old = shoal[at];
            if (Math.hypot(old.x - fish.x, old.y - fish.y) < 60) Object.assign(fish, { x: old.x + (fish.x - old.x) * 0.35, y: old.y + (fish.y - old.y) * 0.35 });
          });
        shoal = next;
        if (bodies.length !== shoal.length) bodies = shoal.map(bodyOf);
        food = data.food;
      }
    };
  }

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds, now) {
      const moved = place();
      peers = awake(peers, now);
      if (!split && (moved || now - told > 250)) {
        told = now;
        here();
      }
      // Quem chega espera um instante: pode ser que o lago já exista em outra janela.
      if (!shoal.length && (split || Date.now() - me.born > 450)) settle();
      // Com poucos quadros, vários passos curtos: os peixes não ficam lentos junto com a tela.
      const passed = before ? Math.min(0.3, (now - before) / 1000) : seconds;
      before = now;
      const pace = still ? passed * 0.45 : passed;
      if (split || leading()) {
        for (let rest = pace; rest > 0; rest -= 0.05) swim(shoal, rects(), food, Math.min(0.05, rest), Math.random);
        if (peers.length && shoal.length) say({ kind: "pond", id: me.id, shoal: pack(shoal), food });
      } else
        for (const fish of shoal) {
          fish.x += Math.cos(fish.angle) * fish.speed * pace;
          fish.y += Math.sin(fish.angle) * fish.speed * pace;
        }

      const ratio = scale();
      const key = `${view.x},${view.y},${canvas.width},${canvas.height}`;
      if (planted !== key) {
        planted = key;
        garden.begin(ratio);
        for (const lily of liliesIn(view)) drawLily(garden.paint, lily, colours.greens);
        garden.send();
      }
      swimmers.begin(ratio);
      const windows = split ? frames : [view];
      shoal.forEach((fish, at) => {
        follow(bodies[at], fish, at, pace);
        if (contains(view, fish, 160)) drawFish(swimmers.paint, bodies[at], fish, at, colours.shade);
        const seen = contains(windows[0], fish);
        if (inside[at] !== undefined && inside[at] !== seen) onCross(seen);
        inside[at] = seen;
      });
      swimmers.paint.fillStyle = "#ffdf9e";
      for (const crumb of food) {
        swimmers.paint.beginPath();
        swimmers.paint.arc(crumb.x, crumb.y, 4, 0, Math.PI * 2);
        swimmers.paint.fill();
      }
      swimmers.send();

      const counted = inside.filter(Boolean).length;
      const others = split ? [frames[1]] : peers.map(({ rect }) => rect);
      const next: Census = { here: counted, there: shoal.filter((fish, at) => !inside[at] && others.some((rect) => contains(rect, fish))).length, windows: split ? 2 : peers.length + 1, covered: !split && peers.some(({ rect }) => covers(view, rect)) };
      if (census !== JSON.stringify(next)) {
        census = JSON.stringify(next);
        onCensus(next);
      }

      drops = drops.filter(({ since }) => now - since < 5000);
      const waves = new Float32Array(RIPPLES * 4);
      drops.forEach(({ x, y, since, force }, at) => waves.set([x - view.x, y - view.y, (now - since) / 1000, force], at * 4));
      gl.uniform4fv(spots.drops, waves);
      gl.uniform2f(spots.origin, view.x, view.y);
      // O relógio do computador é o mesmo nas duas janelas, e a luz no fundo também.
      gl.uniform1f(spots.time, still ? 12 : (Date.now() / 1000) % 5000);
      gl.uniform1f(spots.calm, still ? 0.3 : 1);
      gl.uniform1f(spots.split, split ? 1 : 0);
      if (split) gl.uniform4fv(spots.panes, frames.flatMap(({ x, y, width, height }) => [x, y, width, height]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  });

  const local = ({ clientX, clientY }: PointerEvent): Point => {
    const { left, top } = host.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  };
  const shift = (frame: Rect, dx: number, dy: number) => {
    frame.x = Math.max(8, Math.min(view.width - frame.width - 8, frame.x + dx));
    frame.y = Math.max(60, Math.min(view.height - frame.height - 8, frame.y + dy));
  };
  const feed = (point: Point) => {
    drop(point, true);
    say({ kind: "drop", ...point, food: true });
    onDrop();
  };
  let grip: { at: Point; frame?: Rect; moved: boolean } | null = null;
  let stirred: Point = { x: 0, y: 0 };
  const onDown = (event: PointerEvent) => {
    const at = local(event);
    grip = { at, frame: split ? [...frames].reverse().find((frame) => contains(frame, at)) : undefined, moved: false };
    host.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    const at = local(event);
    const border = { x: event.screenX - event.clientX - window.screenX, y: event.screenY - event.clientY - window.screenY };
    // Com zoom ou outra escala, a conta sai absurda: aí vale a borda estimada.
    if (!split && Math.min(border.x, border.y) >= 0 && Math.max(border.x, border.y) < 320) measured = border;
    if (grip) {
      const [dx, dy] = [at.x - grip.at.x, at.y - grip.at.y];
      if (!grip.moved && Math.hypot(dx, dy) < DRAG) return;
      if (grip.frame) shift(grip.frame, dx, dy);
      grip = { ...grip, at, moved: true };
    } else if (event.pointerType === "mouse" && Math.hypot(at.x - stirred.x, at.y - stirred.y) > 70) {
      stirred = at;
      ripple({ x: at.x + view.x, y: at.y + view.y }, 0.22);
    }
    if (split) host.style.cursor = frames.some((frame) => contains(frame, at)) ? "grab" : "";
  };
  const onUp = (event: PointerEvent) => {
    const at = local(event);
    if (grip && !grip.moved && (!split || grip.frame)) feed({ x: at.x + view.x, y: at.y + view.y });
    grip = null;
  };
  const onCancel = () => (grip = null);
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[event.key];
    if (!step || !split) return;
    event.preventDefault();
    shift(frames[1], step[0], step[1]);
  };
  // Escondida, a janela sai do lago; as outras ficam com os peixes na mesma hora.
  const leave = () => channel?.postMessage({ kind: "bye", id: me.id } satisfies Note);
  const onHide = () => (document.hidden ? leave() : here());
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerup", onUp);
  host.addEventListener("pointercancel", onCancel);
  addEventListener("keydown", onKey);
  addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", onHide);

  return {
    paint,
    /** Troca entre o lago inteiro e as duas janelas de mentira. */
    split(next: boolean) {
      if (next === split) return;
      if (next) leave();
      split = next;
      peers = [];
      food = [];
      place();
      host.style.cursor = "";
      if (split) setFrames();
      settle();
    },
    /** Joga comida no meio, para quem não usa o cursor. */
    feed() {
      const target = split ? frames[Math.floor(Math.random() * 2)] : view;
      for (let crumb = 0; crumb < 3; crumb++) feed({ x: target.x + target.width * (0.35 + Math.random() * 0.3), y: target.y + target.height * (0.35 + Math.random() * 0.3) });
    },
    stop() {
      leave();
      channel?.close();
      loop.stop();
      stopSizing();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onCancel);
      removeEventListener("keydown", onKey);
      removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", onHide);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
