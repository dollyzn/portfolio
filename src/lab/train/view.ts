import * as T from "three";
import { createLoop, onSize } from "../loop";
import { paintAtlas, placeOf } from "./atlas";
import type { Place, Route } from "./route";
import { createScenery, MOST } from "./scenery";
import type { Ride } from "./score";
import { GLASS, PLAIN, THINGS, THINGS_VERTEX, WORLD } from "./shaders";
import type { Heard } from "./sound";

/** As cores de uma hora: o céu de cima e o da linha do horizonte, a silhueta, a névoa, o chão e as luzes. */
export type Hour = { high: string; low: string; glow: string; ink: string; fog: string; soil: string; lamp: string; cool: string; wallHigh: string; wallLow: string; metal: string; cloth: string; dawn: number };
type Options = { hour: Hour; still: boolean; seed: number; route: Route; ride(): Ride; heard(): Heard; /** Onde os botões começam, em pixels a partir do topo. */ foot(): number };

/** Metros por segundo, do trem que se arrasta ao que voa. */
const SLOW = 9;
const FAST = 58;
const EYE = 2.9;
/** A altura do horizonte na janela. */
const SKY = 0.31;
/** O que o lugar pede ao fundo: serras, luzes ao longe, mar, rio e fios. */
const LOOKS: Record<Place, { hills: number; lights: number; sea: number; river: number; wires: number }> = {
  fields: { hills: 1, lights: 0.12, sea: 0, river: 0, wires: 1 },
  forest: { hills: 1.15, lights: 0.04, sea: 0, river: 0, wires: 0 },
  village: { hills: 0.9, lights: 0.5, sea: 0, river: 0, wires: 1 },
  city: { hills: 0.55, lights: 1, sea: 0, river: 0, wires: 0 },
  coast: { hills: 0.7, lights: 0.16, sea: 1, river: 0, wires: 0 },
  river: { hills: 0.9, lights: 0.4, sea: 0, river: 1, wires: 0 },
  station: { hills: 0.7, lights: 0.55, sea: 0, river: 0, wires: 0 },
  tunnel: { hills: 1, lights: 0.1, sea: 0, river: 0, wires: 0 },
  works: { hills: 0.5, lights: 0.7, sea: 0, river: 0, wires: 1 },
};

/** A janela do trem. A posição é da viagem, e o compasso só decide em que lugar ela está. */
export function mountWindow(host: HTMLElement, { hour, still, seed, route, ride, heard, foot }: Options) {
  const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  host.append(renderer.domElement);
  renderer.autoClear = false;
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const sheet = new T.PlaneGeometry(2, 2);
  const target = new T.WebGLRenderTarget(4, 4, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false, type: T.HalfFloatType });
  const atlas = new T.CanvasTexture(paintAtlas());
  atlas.colorSpace = T.NoColorSpace;
  atlas.anisotropy = 4;

  const share = { aspect: { value: 1 }, along: { value: 0 }, eye: { value: EYE }, sky: { value: SKY }, time: { value: 0 }, blur: { value: 0 }, river: { value: 0 }, tube: { value: new T.Vector2(-1e6, -1e6) }, ink: { value: new T.Color() }, fog: { value: new T.Color() }, soil: { value: new T.Color() }, lamp: { value: new T.Color() } };
  const world = new T.ShaderMaterial({ vertexShader: PLAIN, fragmentShader: WORLD, depthTest: false, depthWrite: false, uniforms: { ...share, pixel: { value: 0.002 }, high: { value: new T.Color() }, low: { value: new T.Color() }, glow: { value: new T.Color() }, moon: { value: new T.Vector2(0.34, 0.4) }, sea: { value: 0 }, hills: { value: 1 }, lights: { value: 0 }, wires: { value: 1 }, dawn: { value: 0 } } });
  const things = new T.ShaderMaterial({ vertexShader: THINGS_VERTEX, fragmentShader: THINGS, depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: false, uniforms: { ...share, atlas: { value: atlas }, cool: { value: new T.Color() }, speed: { value: 0 } } });
  const glass = new T.ShaderMaterial({ vertexShader: PLAIN, fragmentShader: GLASS, depthTest: false, depthWrite: false, uniforms: { world: { value: target.texture }, size: { value: new T.Vector2() }, frame: { value: new T.Vector4() }, open: { value: 0 }, rain: { value: 0 }, speed: { value: 0 }, time: share.time, tunnel: { value: 0 }, sway: { value: 0 }, still: { value: still ? 1 : 0 }, lamp: share.lamp, wallHigh: { value: new T.Color() }, wallLow: { value: new T.Color() }, metal: { value: new T.Color() }, cloth: { value: new T.Color() } } });
  const crowd = new T.InstancedBufferGeometry();
  const one = new T.PlaneGeometry(1, 1);
  crowd.setIndex(one.index);
  for (const name of ["position", "uv"] as const) crowd.setAttribute(name, one.attributes[name]);
  const attribute = (name: string, size: number) => {
    const made = new T.InstancedBufferAttribute(new Float32Array(MOST * size), size).setUsage(T.DynamicDrawUsage);
    crowd.setAttribute(name, made);
    return made;
  };
  const [spot, cell, more] = [attribute("spot", 4), attribute("cell", 4), attribute("more", 3)];
  const [back, front, pane] = [world, things, glass].map((material) => {
    const scene = new T.Scene();
    const mesh = new T.Mesh(material === things ? crowd : sheet, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return scene;
  });

  const paint = (next: Hour) => {
    for (const [name, material] of [["high", world], ["low", world], ["glow", world], ["ink", world], ["fog", world], ["soil", world], ["lamp", world], ["cool", things], ["wallHigh", glass], ["wallLow", glass], ["metal", glass], ["cloth", glass]] as const) (material.uniforms[name].value as T.Color).set(next[name]);
    world.uniforms.dawn.value = next.dawn;
  };
  paint(hour);

  let [width, height] = [1, 1];
  let level = 0;
  let along = 0;
  let clock = 0;
  let [speed, open, rain] = [ride().speed, ride().open, ride().rain];
  const look = { ...LOOKS.fields };
  const scenery = createScenery(seed);
  let covered = 0;
  let dark = 0;
  let inTube = false;
  const reach = () => (share.aspect.value / 2) * 1.02;

  const size = () => {
    const dense = Math.min(2, devicePixelRatio) * [1, 0.8, 0.6, 0.45][level];
    renderer.setPixelRatio(dense);
    renderer.setSize(width, height, false);
    covered = foot();
    // A janela fica acima dos botões e deixa um dedo de parede em volta.
    const side = Math.max(14, Math.min(54, width * 0.035));
    const top = Math.max(60, height * 0.075);
    const low = Math.max(20, height - covered + 18);
    const frame = [side, low, width - side * 2, Math.max(120, height - top - low)];
    glass.uniforms.size.value.set(width * dense, height * dense);
    (glass.uniforms.frame.value as T.Vector4).set(...(frame.map((value) => value * dense) as [number, number, number, number]));
    share.aspect.value = frame[2] / frame[3];
    const tall = Math.min(1080, Math.round(frame[3] * dense));
    target.setSize(Math.round(tall * share.aspect.value), tall);
    world.uniforms.pixel.value = 1 / tall;
  };
  size();

  const drive = (seconds: number) => {
    const wish = ride();
    const { bar, mix, jolt } = heard();
    const soft = (now: number, to: number, pace: number) => now + (to - now) * (1 - Math.exp(-seconds * pace));
    [speed, open, rain] = [soft(speed, wish.speed, 1.1), soft(open, wish.open, 14), soft(rain, wish.rain, 1.5)];
    // Sem música, a viagem já corre: o compasso é contado no relógio.
    const now = bar < 0 ? 0 : bar;
    const { place, rare } = route.at(now);
    const pace = (SLOW + (FAST - SLOW) * speed ** 1.2) * (still ? 0.16 : 1);
    along += pace * seconds;
    const goal = LOOKS[place];
    for (const name of Object.keys(look) as (keyof typeof look)[]) look[name] = soft(look[name], goal[name], name === "wires" ? 3 : name === "river" ? 1.6 : 0.8);
    Object.assign(world.uniforms.sea, { value: look.sea });
    Object.assign(world.uniforms.hills, { value: look.hills });
    Object.assign(world.uniforms.lights, { value: look.lights });
    Object.assign(world.uniforms.wires, { value: look.wires });
    share.river.value = look.river;
    const tube = place === "tunnel";
    if (tube !== inTube) {
      inTube = tube;
      // A boca do túnel está na beirada da janela no primeiro tempo do compasso.
      const edge = along + reach() * 3.4 + 0.2;
      if (tube) share.tube.value.set(edge, 1e9);
      else share.tube.value.y = edge;
    }
    dark = soft(dark, tube ? 1 : 0, 6);
    scenery.move(along, reach(), place, rare, seconds);
    share.along.value = along;
    share.blur.value = still ? 0 : Math.min(1, pace / FAST);
    things.uniforms.speed.value = pace;
    // Cada roda que passa na emenda sacode a janela um nada.
    share.sky.value = SKY - (still ? 0 : Math.exp(-jolt * 15) * Math.sin(jolt * 60) * 0.0028 * (mix ? 1 : 0));
    Object.assign(glass.uniforms.open, { value: open });
    Object.assign(glass.uniforms.rain, { value: rain });
    Object.assign(glass.uniforms.speed, { value: speed });
    glass.uniforms.tunnel.value = dark;
    glass.uniforms.sway.value = open * (0.35 + speed);
    return place;
  };
  const fill = () => {
    const { things: all } = scenery;
    const count = Math.min(MOST, all.length);
    for (let at = 0; at < count; at++) {
      const { figure, along: where, away, wide, tall, up, luck, flip } = all[at];
      const { x, y, wide: w, tall: h } = placeOf(figure);
      spot.setXYZW(at, where, away, wide, tall);
      cell.setXYZW(at, x, y, w, h);
      more.setXYZ(at, up, luck, flip ? 1 : 0);
    }
    crowd.instanceCount = count;
    spot.needsUpdate = cell.needsUpdate = more.needsUpdate = true;
  };
  // A viagem começa com a paisagem já no lugar.
  for (let at = 0; at < 1400; at++) drive(1 / 30);

  const unsize = onSize(host, (wide, high) => {
    [width, height] = [wide, high];
    size();
  });
  let shown: Place | null = null;
  const loop = createLoop({
    heavy: true,
    levels: 4,
    onLevel(next) {
      level = Math.min(3, next);
      size();
    },
    step(seconds) {
      clock += seconds;
      share.time.value = clock % 3600;
      if (Math.abs(foot() - covered) > 2) size();
      const place = drive(seconds);
      if (place !== shown) host.dataset.place = shown = place;
      fill();
      renderer.setRenderTarget(target);
      renderer.render(back, flat);
      renderer.render(front, flat);
      renderer.setRenderTarget(null);
      renderer.render(pane, flat);
    },
  });
  return {
    paint,
    /** Do topo da janela até o pé dela, em pixels: a faixa que o trinco percorre. */
    get span() {
      const dense = renderer.getPixelRatio();
      const { y, w } = glass.uniforms.frame.value as T.Vector4;
      return { top: height - (y + w) / dense, tall: (w / dense) * 0.66 };
    },
    stop() {
      loop.stop();
      unsize();
      for (const each of [world, things, glass, sheet, one, crowd, target, atlas]) each.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
export type TrainWindow = ReturnType<typeof mountWindow>;
