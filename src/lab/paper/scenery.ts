import * as T from "three";
import type { Land } from "./life";
import type { Palette } from "./palette";

type Spot = readonly [x: number, y: number];
export type Inks = Record<keyof Palette, T.Material & { color: T.Color }>;
/** O que treme no papel: o traço refeito à mão a cada instante, e o lápis, que falha. */
export type Shake = { boil: { value: number }; chalk: { value: number } };

/** Um número qualquer, mas sempre o mesmo para a mesma conta. */
export const dice = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Papel: cor chapada com fibra, e um contorno que treme como desenho animado feito à mão. */
export function paperInk(shake: Shake, more: { stroke?: boolean; flat?: { value: number }; map?: T.Texture; clear?: boolean } = {}) {
  const ink = new T.MeshLambertMaterial({ side: T.DoubleSide, map: more.map ?? null, alphaTest: more.map ? 0.5 : 0, transparent: !!more.clear, opacity: more.clear ? 0.86 : 1 });
  ink.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uBoil: shake.boil, uChalk: shake.chalk, uFlat: more.flat ?? { value: 0 } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uBoil; varying vec3 vGrain;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vGrain = position;
        transformed.x += (sin(position.y * 13.0 + uBoil * 2.1) + sin(position.x * 9.0 + uBoil * 4.3)) * ${more.map ? "0.0035" : "0.0026"} * step(0.5, uBoil);
        transformed.y += (sin(position.x * 11.0 + uBoil * 3.7) + sin(position.y * 17.0 + uBoil * 1.3)) * ${more.map ? "0.0035" : "0.0026"} * step(0.5, uBoil);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uBoil, uChalk, uFlat; varying vec3 vGrain;
        float speck(vec2 at) { return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453); }
        float fibre(vec2 at) { vec2 cell = floor(at), part = fract(at); part *= part * (3.0 - 2.0 * part); return mix(mix(speck(cell), speck(cell + vec2(1, 0)), part.x), mix(speck(cell + vec2(0, 1)), speck(cell + 1.0), part.x), part.y); }`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec2 weave = vGrain.xy + vGrain.z * 1.7;
        ${more.stroke ? "if (fibre(weave * 190.0 + uBoil) < uChalk * 0.62) discard;" : "diffuseColor.rgb *= mix(0.965 + 0.05 * fibre(weave * vec2(70.0, 210.0)) + 0.02 * fibre(weave * 420.0), 1.0, uFlat);"}`)
      .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, diffuseColor.rgb, uFlat);\n#include <opaque_fragment>");
  };
  ink.customProgramCacheKey = () => `papel${Number(!!more.stroke)}${Number(!!more.map)}`;
  return ink;
}

/** Um risco de caneta: mais grosso no meio da curva, mais fino onde a mão tem pressa. */
export function stroke(points: readonly Spot[], thick: number, seed = 1) {
  const at: number[] = [];
  const faces: number[] = [];
  points.forEach(([x, y], index) => {
    const [before, after] = [points[Math.max(0, index - 1)], points[Math.min(points.length - 1, index + 1)]];
    const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
    const long = Math.hypot(dx, dy) || 1;
    const edge = Math.min(1, (Math.min(index, points.length - 1 - index) + 0.6) / 2);
    const half = thick * 0.5 * edge * (0.78 + 0.44 * dice(seed + Math.floor(index / 3)));
    at.push(x - (dy / long) * half, y + (dx / long) * half, 0.004, x + (dy / long) * half, y - (dx / long) * half, 0.004);
    if (index) faces.push(index * 2 - 2, index * 2 - 1, index * 2, index * 2, index * 2 - 1, index * 2 + 1);
  });
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}

const line = (from: number, to: number, steps: number, height: (x: number) => number): Spot[] => Array.from({ length: steps + 1 }, (_, at) => [from + ((to - from) * at) / steps, height(from + ((to - from) * at) / steps)] as const);
/** Uma tira de papel com a beirada de cima recortada. */
const cutOut = (edge: readonly Spot[], low: number) => new T.ShapeGeometry(new T.Shape([...edge, [edge.at(-1)![0], low] as Spot, [edge[0][0], low] as Spot].map(([x, y]) => new T.Vector2(x, y))));
const round = (x: number, y: number, size: number, steps = 30, seed = 3): Spot[] => Array.from({ length: steps + 2 }, (_, at) => {
  const angle = (at / steps) * Math.PI * 2 - 0.4;
  const far = size * (1 + 0.05 * Math.sin(angle * 3 + seed));
  return [x + Math.cos(angle) * far, y + Math.sin(angle) * far] as const;
});

/** Uma peça do livro que se levanta: dobra no pé, com um pequeno excesso e volta. */
type Piece = { node: T.Group; /** Quando ela se levanta, de 0 a 1 na abertura. */ when: number; /** Onde fica, em partes da largura. */ part?: number; sway?: number; hangs?: boolean; wave?: number };

/** O cenário: morros, árvores, nuvens penduradas e um mar de tiras, tudo papel recortado. */
export function createScenery(inks: Inks, thick: number) {
  const root = new T.Group();
  const pieces: Piece[] = [];
  const shapes: T.BufferGeometry[] = [];
  const mesh = (shape: T.BufferGeometry, ink: T.Material, shade = true) => {
    shapes.push(shape);
    const made = new T.Mesh(shape, ink);
    made.castShadow = shade && ink !== inks.stroke;
    made.receiveShadow = true;
    return made;
  };
  const piece = (when: number, [x, y, z]: readonly [number, number, number], parts: T.Mesh[], more: Partial<Piece> = {}) => {
    const node = new T.Group();
    node.add(...parts);
    node.position.set(x, y, z);
    root.add(node);
    pieces.push({ node, when, ...more });
    return node;
  };
  const scribble = (from: number, to: number, height: (x: number) => number, seed: number, count: number) =>
    Array.from({ length: count }, (_, at) => {
      const x = from + (to - from) * ((at + dice(seed + at)) / count);
      const [y, long] = [height(x) - 0.06 - dice(seed + at * 3) * 0.16, 0.05 + dice(seed + at * 7) * 0.08];
      return stroke(line(x, x + long, 5, (one) => y - (one - x) * 0.5), thick * 0.7, seed + at);
    });

  // O campo: plano, com a beirada da praia recortada.
  const shore = line(-5, 5, 90, (x) => -0.66 - Math.sin(x * 2.3) * 0.045 - Math.sin(x * 5.1 + 1) * 0.02);
  const field = mesh(new T.ShapeGeometry(new T.Shape([...shore, [5, 1.8] as Spot, [-5, 1.8] as Spot].map(([x, y]) => new T.Vector2(x, y)))), inks.field, false);
  const beach = mesh(stroke(shore, thick, 5), inks.stroke, false);
  const sea = mesh(new T.PlaneGeometry(12, 8).translate(0, -4.5, -0.03), inks.sea, false);
  const floor = new T.Group();
  floor.add(field, beach, sea);
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);

  const far = (x: number) => 0.62 + Math.sin(x * 1.15 + 0.6) * 0.2 + Math.sin(x * 2.9) * 0.06;
  const near = (x: number) => 0.32 + Math.sin(x * 1.5 + 2.6) * 0.14 + Math.sin(x * 3.7 + 1) * 0.035;
  for (const [height, ink, z, when, seed] of [[far, inks.far, -1.75, 0.12, 11], [near, inks.near, -1.15, 0.26, 23]] as const) {
    const edge = line(-4.4, 4.4, 110, height);
    piece(when, [0, 0, z], [mesh(cutOut(edge, -0.05), ink), mesh(stroke(edge, thick * 1.15, seed), inks.stroke), ...scribble(-4, 4, height, seed, 26).map((one) => mesh(one, inks.stroke))]);
  }
  // Árvores de pirulito e de pinheiro, e capim: riscos, como em um caderno.
  const tree = (size: number, seed: number) => {
    const crown = dice(seed) > 0.5 ? round(0, size * 0.68, size * 0.3, 26, seed) : ([[-0.28, 0.3], [-0.13, 0.52], [-0.22, 0.5], [-0.09, 0.74], [-0.15, 0.72], [0, 1], [0.15, 0.72], [0.09, 0.74], [0.22, 0.5], [0.13, 0.52], [0.28, 0.3], [-0.28, 0.3]] as Spot[]).map(([x, y]): Spot => [x * size, y * size]);
    const trunk = line(0, 1, 6, (y) => y).map(([y]): Spot => [Math.sin(y * 4 + seed) * 0.008, y * size * 0.42]);
    return [mesh(new T.ShapeGeometry(new T.Shape(crown.map(([x, y]) => new T.Vector2(x, y)))).translate(0, 0, -0.002), inks.leaf), mesh(stroke(crown, thick, seed), inks.stroke), mesh(stroke(trunk, thick * 1.6, seed + 1), inks.stroke), ...[0.5, 0.62, 0.74].map((y, at) => mesh(stroke(line(-0.07 * size, 0.06 * size, 4, (x) => y * size + x * 0.5), thick * 0.7, seed + at), inks.stroke))];
  };
  [[-0.9, -0.8, 0.5, 3], [-0.66, -0.98, 0.36, 8], [0.8, -0.86, 0.44, 5], [0.98, -0.62, 0.6, 14]].forEach(([part, z, size, seed], at) => piece(0.4 + at * 0.05, [0, 0, z], tree(size, seed), { part, sway: 0.03 }));
  for (let at = 0; at < 12; at++) {
    const [seed, tall] = [at * 5 + 40, 0.05 + dice(at + 9) * 0.05];
    const blades = [-0.5, 0, 0.55].map((lean, one) => mesh(stroke(line(0, 1, 5, (y) => y).map(([y]): Spot => [lean * tall * y * y + (one - 1) * 0.008, y * tall * (one === 1 ? 1.25 : 1)]), thick * 0.8, seed + one), inks.stroke));
    const flower = at % 4 === 1 ? [mesh(new T.CircleGeometry(0.022, 10).translate(0, tall * 1.3, 0.002), inks.sun)] : [];
    piece(0.5 + dice(at) * 0.3, [0, 0, -0.6 + dice(seed) * 1.1], [...blades, ...flower], { part: (at % 2 ? 1 : -1) * (0.5 + dice(at + 2) * 0.48), sway: 0.12 });
  }
  // O mar: tiras que andam para lados opostos, e a espuma riscada em cada uma.
  [0.84, 1.08, 1.36, 1.72].forEach((z, at) => {
    const wave = (x: number) => 0.075 + at * 0.012 + Math.abs(Math.sin(x * 3.1 + at * 1.3)) * 0.05;
    const edge = line(-4.5, 4.5, 130, wave);
    piece(0.34 + at * 0.06, [0, -0.02, z], [mesh(cutOut(edge, -0.5), at % 2 ? inks.foam : inks.sea), mesh(stroke(edge, thick, at + 60), inks.stroke)], { wave: at % 2 ? 1 : -1 });
  });
  // O céu: o sol e as nuvens descem pendurados em linha, como no teatrinho de caixa.
  const string = (x: number, y: number) => mesh(stroke([[x, y], [x + 0.004, y + 1], [x, y + 5]], thick * 0.34, 2), inks.stroke, false);
  const sun = round(0, 0, 0.17, 34, 1);
  const rays = Array.from({ length: 11 }, (_, at) => {
    const angle = (at / 11) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return mesh(stroke([0.225, 0.25, 0.275, 0.3 + dice(at) * 0.03].map((far): Spot => [cos * far, sin * far]), thick, at), inks.stroke, false);
  });
  const star = piece(0.3, [0, 1.42, -1.95], [mesh(new T.ShapeGeometry(new T.Shape(sun.map(([x, y]) => new T.Vector2(x, y)))), inks.sun, false), mesh(stroke(sun, thick, 4), inks.stroke, false), string(0, 0.17), ...rays], { part: 0.6, hangs: true, sway: 0.03 });
  const clouds = [[-0.62, 1.3, -1.45, 1], [0.12, 1.56, -1.62, 0.8], [0.9, 1.14, -1.3, 0.62], [-0.2, 1.98, -1.7, 1.05], [0.66, 2.2, -1.6, 0.9]].map(([part, y, z, size], at) => {
    const puffs: Spot[] = [];
    for (let step = 0; step <= 44; step++) {
      const angle = Math.PI - (step / 44) * Math.PI;
      const far = 1 + 0.2 * Math.abs(Math.sin(angle * 3.5 + at));
      puffs.push([Math.cos(angle) * 0.27 * size * far, Math.sin(angle) * 0.13 * size * far]);
    }
    const whole = [...puffs, puffs[0]];
    return piece(0.34 + at * 0.06, [0, y, z], [mesh(new T.ShapeGeometry(new T.Shape(whole.map(([x, y]) => new T.Vector2(x, y)))), inks.foam, false), mesh(stroke(whole, thick, at + 80), inks.stroke, false), string(0, 0.13 * size)], { part, hangs: true, sway: 0.05 });
  });
  void clouds;

  const spring = (part: number) => (part >= 1 ? 1 : 1 - Math.exp(-5.2 * part) * Math.cos(part * 8.2));
  return {
    root,
    sun: star,
    /** `open` vai de 0, tudo deitado, a 1, tudo em pé. */
    step(open: number, clock: number, { wide }: Pick<Land, "wide">, still: boolean) {
      for (const { node, when, part, sway = 0, hangs, wave } of pieces) {
        const own = open >= 1 ? 1 : Math.max(0, (open - when) / 0.46);
        node.visible = own > 0;
        if (!node.visible) continue;
        const up = spring(own);
        if (part !== undefined) node.position.x = part * wide;
        if (hangs) node.position.y = node.userData.y ??= node.position.y;
        if (hangs) node.position.y += (1 - up) * 1.6;
        else node.rotation.x = (up - 1) * (Math.PI / 2);
        if (still) continue;
        node.rotation.z = Math.sin(clock * 0.9 + when * 40) * sway;
        if (wave) node.position.x = Math.sin(clock * 0.42 + when * 9) * 0.16 * wave;
      }
    },
    stop: () => shapes.forEach((shape) => shape.dispose()),
  };
}
