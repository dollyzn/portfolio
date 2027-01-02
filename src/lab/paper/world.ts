import * as T from "three";
import { bare, createLoop, grain, onSize } from "../loop";
import { createBody, MESH, type Body } from "./body";
import type { Bones } from "./bones";
import type { Pose, Spot } from "./flat";
import type { Gait } from "./kind";
import type { Cut, Lifted } from "./lift";
import { call, cheer, createBeast, laneOf, live, SUNK, type Beast, type Land, type Meeting } from "./life";
import { paletteOf, type Palette, type Rgb } from "./palette";
import { createScenery, paperInk, stroke, type Inks, type Shake } from "./scenery";
import type { Picture } from "./sheet";

/** O que se guarda de um bicho: a pele de papel, o esqueleto e as canetas. */
export type Saved = { id: number; skin: Picture; bones: Bones; gait: Gait; ratio: number; tall: number; inks: Rgb[]; thick: number; strong: number };
export type Told = {
  onMeet(how: Meeting, one: Beast, two: Beast): void;
  onStep(beast: Beast): void;
  onSplash(hard: number, beast: Beast): void;
  onLand(hard: number, beast: Beast): void;
  onPeel(): void;
  onTear(): void;
  onBorn(): void;
};
type Options = Told & { night: boolean; still: boolean; /** Batidas da música, agora. */ beat(): number };

type Kept = { info: Saved; beast: Beast; body: Body; mesh: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>; at: Float32Array; flat: { value: number }; tint: T.Color; birth: { since: number; wait: number; from: T.Vector3; size: number; lit: T.Color; landed: boolean } | null };

const PEEL = { start: 0.35, long: 1.25, stand: 1.75, leap: 1.95, land: 2.75 };
const ease = (part: number) => part * part * (3 - 2 * part);
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const drawn = ({ data, width, height }: Picture) => {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  return canvas;
};
const textured = (image: TexImageSource | HTMLCanvasElement) => {
  const map = image instanceof HTMLVideoElement ? new T.VideoTexture(image) : new T.Texture(image as HTMLCanvasElement);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  if (!(image instanceof HTMLVideoElement)) map.needsUpdate = true;
  return map;
};

/** A foto por cima de tudo. Ela se rasga a partir da folha, e o mundo aparece por baixo. */
const TEAR = {
  vertexShader: "varying vec2 at; void main() { at = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5); gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: `
    uniform sampler2D photo; uniform vec2 crop, wide; uniform vec2 corners[4]; uniform float open, seen, clock, hole; varying vec2 at;
    float speck(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + 1.0), f.x), f.y); }
    void main() {
      float away = -1e3, along = 0.0;
      for (int side = 0; side < 4; side++) {
        vec2 from = corners[side] * wide, to = corners[(side + 1) % 4] * wide, edge = normalize(to - from + 1e-5);
        float gap = dot(at * wide - from, vec2(edge.y, -edge.x));
        if (gap > away) { away = gap; along = dot(at * wide - from, edge) + float(side) * 3.0; }
      }
      // Na hora de descolar, a folha da foto dá lugar à folha de verdade, igual e no mesmo lugar.
      if (hole > 0.5 && away < 0.0) discard;
      vec3 colour = texture2D(photo, vec2((at.x - 0.5) * crop.x + 0.5, 0.5 - (at.y - 0.5) * crop.y)).rgb;
      // Enquanto procura: o resto escurece um pouco, e a folha ganha um risco de giz em volta.
      colour *= 1.0 - 0.45 * seen * smoothstep(0.0, 0.02, away);
      float dash = smoothstep(0.35, 0.5, abs(fract(along * 9.0 - clock * 0.9) - 0.5) + 0.12);
      colour = mix(colour, vec3(1.0), seen * dash * smoothstep(0.0065, 0.0035, abs(away - 0.006 + 0.003 * soft(at * 40.0))));
      if (open > 0.0) {
        float ragged = (soft(at * wide * 5.0) - 0.5) * 0.16 + (soft(at * wide * 19.0) - 0.5) * 0.05 + (soft(at * wide * 70.0) - 0.5) * 0.014;
        float edge = open * 2.6 + ragged * smoothstep(0.0, 0.12, open);
        if (away < edge) discard;
        float lip = away - edge, fringe = 0.02 + 0.014 * soft(at * wide * 31.0);
        colour *= 1.0 - 0.5 * smoothstep(0.09, 0.0, lip - fringe) * smoothstep(0.0, 0.1, open);
        if (lip < fringe * smoothstep(0.0, 0.1, open)) colour = vec3(0.93 + 0.07 * soft(at * wide * 160.0));
      }
      gl_FragColor = vec4(colour, 1.0);
      #include <colorspace_fragment>
    }`,
};

/** O mundo de papel. */
export function mountWorld(host: HTMLElement, { night, still, beat, ...told }: Options) {
  const renderer = new T.WebGLRenderer({ antialias: devicePixelRatio < 2 && !bare(), powerPreference: "high-performance" });
  host.append(renderer.domElement);
  renderer.shadowMap.enabled = !bare();
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NoToneMapping;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, 0.05, 40);
  const back = new T.Color();
  scene.background = back;
  const sky = new T.HemisphereLight("#ffffff", "#d8cfc4", 1.9);
  const lamp = new T.DirectionalLight("#fff6e8", 2.1);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.002;
  lamp.shadow.normalBias = 0.01;
  lamp.shadow.radius = 4;
  scene.add(sky, lamp, lamp.target);

  const shake: Shake = { boil: { value: 0 }, chalk: { value: 0 } };
  const inks = Object.fromEntries((["sky", "far", "near", "field", "sea", "foam", "sun", "stroke", "leaf"] as const).map((name) => [name, paperInk(shake, { stroke: name === "stroke" })])) as unknown as Inks;
  const scenery = createScenery(inks, 0.011);
  scene.add(scenery.root);

  // A folha de verdade, deitada no campo.
  const sheetFlat = { value: 1 };
  const sheetInk = paperInk(shake, { flat: sheetFlat });
  const sheet = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sheetInk);
  /** A cor que deixa o papel da foto branco de novo, quando ele já faz parte do mundo. */
  const clean = new T.Color(1, 1, 1);
  sheet.receiveShadow = true;
  sheet.visible = false;
  sheet.position.y = 0.003;
  scene.add(sheet);

  const empty = textured(Object.assign(document.createElement("canvas"), { width: 2, height: 2 }));
  const veil = new T.ShaderMaterial({ ...TEAR, depthTest: false, depthWrite: false, uniforms: { photo: { value: empty as T.Texture }, crop: { value: new T.Vector2(1, 1) }, wide: { value: new T.Vector2(1, 1) }, corners: { value: Array.from({ length: 4 }, (_, at) => new T.Vector2(Number(at === 1 || at === 2), Number(at > 1))) }, open: { value: 1 }, seen: { value: 0 }, clock: { value: 0 }, hole: { value: 0 } } });
  const photo = new T.Mesh(new T.PlaneGeometry(2, 2), veil);
  photo.frustumCulled = false;
  photo.renderOrder = 10;
  photo.visible = false;
  scene.add(photo);

  const herd: Kept[] = [];
  const land: Land & { sky: [number, number] } = { wide: 1.6, field: [-0.62, 0.5], sea: [0.96, 1.22], sky: [0.72, 1.3] };
  let [width, height] = [1, 1];
  let dock = 0;
  let night_ = night;
  let clock = 0;
  let level = 0;
  /** De 0, a foto inteira por cima, a 1, só o mundo. `heading` é para onde ela vai. */
  let open = 1;
  let heading: -1 | 0 | 1 = 0;
  let source: { draw: HTMLVideoElement | HTMLCanvasElement; map: T.Texture } | null = null;
  const aim = { corners: null as Spot[] | null, seen: 0 };
  /** De onde a câmera parte: o lugar do celular de verdade, no mundo da folha. */
  let start: { at: T.Vector3; turn: T.Quaternion; fov: number } | null = null;
  let glide = 1;
  let birth: { since: number; cuts: Kept[]; torn: boolean; peeled: boolean } | null = null;
  const view = { at: new T.Vector3(), turn: new T.Quaternion(), fov: 32 };
  const nudge = { x: 0, y: 0, wantX: 0, wantY: 0 };
  let held: { one: Kept; x: number; y: number; moved: number; since: number } | null = null;
  const colours: { now: Palette; want: Palette } = { now: paletteOf([], night), want: paletteOf([], night) };

  const repaint = (at = 1) => {
    for (const name of Object.keys(inks) as (keyof Palette)[]) {
      colours.now[name] = colours.now[name].map((part, side) => part + (colours.want[name][side] - part) * at) as Rgb;
      inks[name].color.setRGB(...colours.now[name], T.SRGBColorSpace);
    }
    back.setRGB(...colours.now.sky, T.SRGBColorSpace);
  };
  /** As canetas de quem chegou por último pintam mais. */
  const mix = (quick = false) => {
    const last = herd.at(-1)?.info;
    const all = [...herd].reverse().flatMap(({ info }, at) => info.inks.slice(0, at ? 1 : 4));
    colours.want = paletteOf(all, night_);
    shake.chalk.value = last ? clamp((0.72 - last.strong) * 2) : 0;
    if (quick) repaint();
  };
  repaint();

  const lens = () => {
    const aspect = width / height;
    const tall = Math.max(2.25, 1.9 / aspect);
    const far = tall / 2 / Math.tan((16 * Math.PI) / 180);
    const pitch = aspect < 0.8 ? 0.27 : 0.25;
    const focus = new T.Vector3(0, aspect < 0.8 ? 0.55 : 0.66, 0.12);
    const from = focus.clone().add(new T.Vector3(0, Math.sin(pitch) * far, Math.cos(pitch) * far));
    view.at.copy(from);
    view.turn.setFromRotationMatrix(new T.Matrix4().lookAt(from, focus, new T.Vector3(0, 1, 0)));
    view.fov = 32;
    land.wide = Math.min(2.3, (tall * aspect) / 2) * 0.97;
    const top = focus.y + tall / 2;
    land.sky = [0.78, clamp(top - 0.95 - (aspect < 0.8 ? dock * tall * 0.3 : 0), 0.9, 1.7)];
    const reach = Math.max(1.5, land.wide + 0.3);
    lamp.position.set(-1.6, 3.4, 2.2);
    lamp.target.position.set(0, 0.1, 0);
    Object.assign(lamp.shadow.camera, { left: -reach, right: reach, top: 1.9, bottom: -1.7, near: 0.5, far: 7.5 });
    lamp.shadow.camera.updateProjectionMatrix();
    veil.uniforms.wide.value.set(Math.max(1, aspect), Math.max(1, 1 / aspect));
    crop();
  };
  const crop = () => {
    if (!source) return;
    const [w, h] = source.draw instanceof HTMLVideoElement ? [source.draw.videoWidth, source.draw.videoHeight] : [source.draw.width, source.draw.height];
    const [own, want] = [w / (h || 1), width / height];
    veil.uniforms.crop.value.set(Math.min(1, want / own), Math.min(1, own / want));
  };
  const unsize = onSize(host, (wide, tall) => {
    [width, height] = [wide, tall];
    const most = level > 0 ? 1 : 1.75;
    renderer.setPixelRatio(Math.min(devicePixelRatio, most) * grain());
    renderer.setSize(wide, tall);
    lens();
  });

  const shape = () => {
    const made = new T.PlaneGeometry(1, 1, MESH, MESH);
    return made;
  };
  const keepNew = (info: Saved, born = false): Kept => {
    const body = createBody(info.bones, info.ratio, info.gait);
    const flat = { value: 0.4 };
    const map = textured(drawn(info.skin));
    const ink = paperInk(shake, { map, flat });
    const mesh = new T.Mesh(shape(), ink);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    const size = clamp(0.3 + info.tall * 0.42, 0.34, 0.62) / Math.max(1, info.ratio / 1.5);
    const beast = createBeast({ id: info.id, gait: info.gait, size, ratio: info.ratio, face: info.bones.face, round: info.bones.round }, (Math.abs(info.id) * 0.618034) % 1);
    const one: Kept = { info, beast, body, mesh, at: mesh.geometry.attributes.position.array as Float32Array, flat, tint: new T.Color(1, 1, 1), birth: null };
    herd.push(one);
    scene.add(mesh);
    if (!born) settle(one);
    return one;
  };
  /** Um lugar para quem já morava aqui. */
  const settle = ({ beast }: Kept) => {
    const { gait, seed } = beast;
    beast.x = (((seed * 7.31) % 1) * 2 - 1) * land.wide * 0.75;
    beast.y = gait === "fly" ? land.sky[0] + 0.15 : gait === "swim" ? -SUNK * beast.size : 0;
    beast.z = gait === "swim" ? land.sea[Math.floor(((seed * 3.7) % 1) * land.sea.length)] : land.field[0] + ((seed * 5.3) % 1) * (land.field[1] - land.field[0]);
  };

  // Faíscas de caneta: o que aparece quando dois se encontram, e os respingos do mar.
  const sparkShape = stroke([[0, 0], [0, 0.03], [0.002, 0.062]], 0.014, 2);
  const sparks: { mesh: T.Mesh; life: number; vx: number; vy: number; drop: boolean }[] = [];
  const burst = (x: number, y: number, z: number, ink: T.Material, count: number, drop = false) => {
    if (still || level > 1) return;
    for (let at = 0; at < count && sparks.length < 60; at++) {
      const mesh = new T.Mesh(sparkShape, ink);
      const angle = drop ? (at / (count - 1) - 0.5) * 1.9 : (at / count) * Math.PI * 2;
      mesh.position.set(x + Math.sin(angle) * 0.05, y + Math.cos(angle) * 0.05, z);
      mesh.rotation.z = -angle;
      scene.add(mesh);
      sparks.push({ mesh, life: 1, vx: Math.sin(angle) * (drop ? 0.5 : 0.3), vy: Math.cos(angle) * (drop ? 1.1 : 0.3), drop });
    }
  };

  const spot = new T.Vector3();
  const hints: Parameters<typeof live>[4] = {
    onMeet(one, two, how) {
      burst((one.x + two.x) / 2, Math.max(one.y + one.size, two.y + two.size) + 0.06, Math.max(one.z, two.z), inks.stroke, 7);
      told.onMeet(how, one, two);
    },
    onStep: told.onStep,
    onSplash(one, hard) {
      if (hard > 0.15) burst(one.x, 0.06, one.z + 0.05, inks.foam, 6, true);
      told.onSplash(hard, one);
    },
    onLand: (one, hard) => told.onLand(hard, one),
  };

  /** Põe o papel no lugar: o corpo diz a forma, e a vida diz onde. */
  const dress = (one: Kept) => {
    const { beast, body, mesh, at } = one;
    const since = one.birth ? clock - one.birth.since - one.birth.wait : Infinity;
    const risen = one.birth ? clamp((since - PEEL.start) / PEEL.long) : 1;
    const tremble = one.birth && since < PEEL.start + 0.3 ? Math.sin(clock * 90) * 0.5 : 0;
    body.pose(at, { beat: beast.beat, pace: beast.pace * (still ? 0.6 : 1), risen: still && one.birth ? 1 : risen, stand: one.birth ? Math.PI / 2 - clamp(Math.asin(clamp(-camera.getWorldDirection(spot).y)) - 0.62, 0, 1.1) : undefined, stretch: beast.stretch, lean: beast.lean * beast.face * (beast.turn < 0 ? -1 : 1) * (beast.gait === "roll" ? beast.face : 1), joy: still ? 0 : Math.max(beast.joy, Math.abs(tremble)) });
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.position.set(beast.x, beast.y + 0.004, beast.z);
    mesh.rotation.y = ((1 - clamp(beast.turn, -1, 1)) / 2) * Math.PI * (beast.seed > 0.5 ? 1 : -1);
    mesh.scale.setScalar(one.birth ? one.birth.size : beast.size);
  };

  /** Os primeiros instantes: deitado na folha, descolando, em pé e, num salto, no mundo. */
  const arrive = (one: Kept, seconds: number) => {
    const { birth: born, beast } = one;
    if (!born) return;
    const since = clock - born.since - born.wait;
    const leap = clamp((since - PEEL.leap) / (PEEL.land - PEEL.leap));
    one.flat.value = 1 - 0.6 * ease(clamp((since - PEEL.start) / PEEL.long));
    one.tint.copy(born.lit).lerp(new T.Color(1, 1, 1), ease(clamp((since - PEEL.start) / 1.1)));
    one.mesh.material.color.copy(one.tint);
    beast.beat = clock * 1.6;
    beast.stretch += ((since > PEEL.leap - 0.25 && leap <= 0 ? 0.82 : 1 + Math.sin(leap * Math.PI) * 0.16) - beast.stretch) * (1 - Math.exp(-seconds * 14));
    beast.joy = since > PEEL.start + PEEL.long ? 0.7 : 0;
    const goal = { x: clamp(born.from.x * 0.8, -land.wide * 0.7, land.wide * 0.7), y: beast.gait === "fly" ? land.sky[0] : beast.gait === "swim" ? -SUNK * beast.size : 0, z: beast.gait === "swim" ? land.sea[0] : beast.gait === "fly" ? 0.2 : Math.min(land.field[1], born.from.z + 0.3) };
    const part = ease(leap);
    const arc = beast.gait === "fly" ? 0.15 : 0.5;
    beast.x = born.from.x + (goal.x - born.from.x) * part;
    beast.z = born.from.z + (goal.z - born.from.z) * part;
    beast.y = goal.y * part + Math.sin(leap * Math.PI) * arc;
    born.size += (0 + (one.info.tall + (beast.size - one.info.tall) * part) - born.size) * 1;
    if (leap < 1) return;
    one.birth = null;
    beast.vy = 0;
    beast.spring = -5;
    if (beast.gait === "swim") hints.onSplash(beast, 0.9);
    else if (beast.gait !== "fly") hints.onLand(beast, 0.8);
    beast.goal = null;
    beast.rest = 0.8;
    beast.shy = 1.5;
  };

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = next;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1) * grain());
      if (next > 1) renderer.shadowMap.enabled = lamp.castShadow = false;
    },
    step(seconds, now) {
      clock += seconds;
      // O traço se refaz oito vezes por segundo, como desenho animado a lápis.
      shake.boil.value = still ? 0 : 1 + (Math.floor(now / 125) % 7);
      if (birth) {
        const since = clock - birth.since;
        if (!birth.peeled && since > PEEL.start) {
          birth.peeled = true;
          told.onPeel();
        }
        if (!birth.torn && since > PEEL.leap) {
          birth.torn = true;
          heading = 1;
          glide = 0;
          aim.corners = null;
          told.onTear();
          mix();
        }
        birth.cuts.forEach((one) => arrive(one, seconds));
        if (birth.cuts.every((one) => !one.birth)) {
          birth = null;
          told.onBorn();
        }
      }
      if (heading) {
        open = clamp(open + (heading * seconds) / (still ? 0.35 : heading > 0 ? 1.9 : 0.8));
        if (open === (heading > 0 ? 1 : 0)) heading = 0;
        if (open === 1) show(null);
      }
      if (glide < 1 && !(birth && !birth.torn)) glide = Math.min(1, glide + seconds / (still ? 0.01 : 2.3));
      veil.uniforms.open.value = open >= 1 ? 1 : ease(open);
      veil.uniforms.hole.value = Number(!!birth);
      veil.uniforms.clock.value = still ? 0 : clock;
      aim.seen += (Number(!!aim.corners && open === 0 && !birth) - aim.seen) * (1 - Math.exp(-seconds * 8));
      veil.uniforms.seen.value = aim.seen;
      if (aim.corners && !birth) aim.corners.forEach(([x, y], at) => veil.uniforms.corners.value[at].lerp(new T.Vector2(x, y), 1 - Math.exp(-seconds * 11)));
      const covered = open === 0 && !birth;
      photo.visible = !!source && open < 1;
      scenery.root.visible = open > 0;
      for (const one of herd) one.mesh.visible = !!one.birth || open > 0.05;
      if (!covered) {
        sheetFlat.value = birth && !birth.torn ? 1 : Math.max(0.1, 1 - open * 1.3);
        sheetInk.color.setRGB(1, 1, 1).lerp(clean, birth && !birth.torn ? 0 : open);
        const calm = herd.filter((one) => !one.birth);
        live(calm.map(({ beast }) => beast), seconds, beat(), land, hints, { still });
        for (const one of herd) {
          dress(one);
        }
        scenery.step(still ? 1 : clamp(open * 1.55), clock, land, still);
        repaint(1 - Math.exp(-seconds * 1.6));
        for (let at = sparks.length - 1; at >= 0; at--) {
          const spark = sparks[at];
          spark.life -= seconds * 1.9;
          if (spark.drop) spark.vy -= seconds * 3.4;
          spark.mesh.position.x += spark.vx * seconds;
          spark.mesh.position.y += spark.vy * seconds;
          spark.mesh.scale.setScalar(Math.max(0.01, spark.life));
          if (spark.life > 0) continue;
          scene.remove(spark.mesh);
          sparks.splice(at, 1);
        }
      }
      // A câmera sai de onde o celular está e desce até o chão do mundo.
      const part = start ? ease(glide) : 1;
      nudge.x += (nudge.wantX - nudge.x) * (1 - Math.exp(-seconds * 3));
      nudge.y += (nudge.wantY - nudge.y) * (1 - Math.exp(-seconds * 3));
      if (start && part < 1) {
        camera.position.copy(start.at).lerp(view.at, part);
        camera.position.y += Math.sin(part * Math.PI) * 0.25;
        camera.quaternion.copy(start.turn).slerp(view.turn, part);
        camera.fov = start.fov + (view.fov - start.fov) * part;
      } else {
        camera.position.copy(view.at).add(spot.set(still ? 0 : nudge.x * 0.16, still ? 0 : nudge.y * 0.07, 0));
        camera.quaternion.copy(view.turn);
        camera.fov = view.fov;
      }
      camera.aspect = width / height;
      camera.setViewOffset(width, height, 0, height * dock * (width < height ? 0.42 : 0.32) * part, width, height);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
  });

  /** O que fica por cima do mundo: a câmera ao vivo, uma foto parada, ou nada. */
  function show(draw: HTMLVideoElement | HTMLCanvasElement | null, now = false) {
    if (source && source.draw !== draw) source.map.dispose();
    if (!draw) {
      source = null;
      veil.uniforms.photo.value = empty;
      return;
    }
    if (source?.draw !== draw) source = { draw, map: textured(draw) };
    source.map.minFilter = T.LinearFilter;
    source.map.generateMipmaps = false;
    veil.uniforms.photo.value = source.map;
    crop();
    if (now) [open, heading] = [0, 0];
    else if (open > 0) heading = -1;
  }

  const rayAt = (x: number, y: number) => {
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
    return ray.ray;
  };
  const flatHit = (x: number, y: number, plane: T.Plane) => rayAt(x, y).intersectPlane(plane, new T.Vector3());
  /** Onde ele aparece na tela, em pixels. */
  const boxOf = ({ beast, info, birth }: Kept) => {
    const size = birth ? birth.size : beast.size;
    const from = spot.set(beast.x, beast.y + size * 0.5, beast.z).project(camera);
    const middle = { x: ((from.x + 1) / 2) * width, y: ((1 - from.y) / 2) * height };
    const edge = spot.set(beast.x, beast.y + size, beast.z).project(camera);
    const half = Math.abs(((1 - edge.y) / 2) * height - middle.y);
    return { ...middle, tall: half, wide: half * info.ratio };
  };
  const under = (x: number, y: number) => {
    let best: { one: Kept; gap: number } | null = null;
    for (const one of herd) {
      if (one.birth) continue;
      const box = boxOf(one);
      const gap = Math.max(Math.abs(x - box.x) / (box.wide + 12), Math.abs(y - box.y) / (box.tall + 12));
      if (gap < 1 && (!best || one.beast.z > best.one.beast.z)) best = { one, gap };
    }
    return best?.one ?? null;
  };
  const drop = () => {
    if (!held) return;
    const { beast } = held.one;
    beast.held = false;
    beast.rest = 0.7;
    beast.goal = null;
    beast.friend = null;
    beast.vx = clamp(beast.vx, -2, 2);
    beast.vy = Math.min(1.6, beast.vy);
    // Solto fora de casa, ele volta para ela: nadador na água, os outros na terra.
    if (beast.gait === "swim") beast.goal = { x: beast.x, y: 0, z: laneOf(beast.z, land) };
    held = null;
  };
  const busy = () => !!birth || open < 0.9;

  return {
    canvas: renderer.domElement,
    show,
    /** O desenho na mesa mudou. */
    fresh: () => void (source && (source.map.needsUpdate = true)),
    /** Onde a folha está na tela, de 0 a 1, ou nada. */
    aim(corners: Spot[] | null) {
      if (corners && !aim.corners) corners.forEach(([x, y], at) => veil.uniforms.corners.value[at].set(x, y));
      aim.corners = corners;
    },
    /** A foto parada vira o palco: os desenhos se soltam dela. Os cantos vão de 0 a 1 na tela. */
    release({ pose, sheet: page, cuts, thick, strong, paper }: Lifted, ids: number[], corners: Spot[]) {
      corners.forEach(([x, y], at) => veil.uniforms.corners.value[at].set(x, y));
      const old = sheetInk.map;
      sheetInk.map = textured(drawn(page));
      sheetInk.needsUpdate = true;
      old?.dispose();
      sheet.visible = true;
      const lit = new T.Color().setRGB(...(paper.map((part) => Math.max(40, part) / 255) as Rgb), T.SRGBColorSpace);
      clean.setRGB(0.92 / lit.r, 0.92 / lit.g, 0.9 / lit.b);
      sheet.scale.set(pose.ratio, 1, 1);
      // Quem ainda estava chegando termina de chegar: a folha agora é de outro.
      for (const one of herd) if (one.birth) {
        one.birth = null;
        one.flat.value = 0.4;
        one.mesh.material.color.set(1, 1, 1);
        settle(one);
      }
      start = standAt(pose);
      glide = 0;
      const made = cuts.map((cut: Cut, at) => {
        const one = keepNew({ id: ids[at], skin: cut.skin, bones: cut.bones, gait: cut.gait, ratio: cut.ratio, tall: cut.tall, inks: cut.inks, thick, strong }, true);
        const from = new T.Vector3((cut.at.x + cut.at.w / 2 - 0.5) * pose.ratio, 0, cut.at.y + cut.at.h * cut.bones.foot - 0.5);
        // A cor do papel já traz a luz da sala: a pele começa com ela e clareia no ar.
        one.birth = { since: clock, wait: at * 0.22, from, size: cut.tall, lit: new T.Color().setRGB(...(cut.lit.map((part) => part / 255) as Rgb), T.SRGBColorSpace), landed: false };
        one.beast.x = from.x;
        one.beast.z = from.z;
        one.mesh.renderOrder = 20;
        return one;
      });
      birth = { since: clock, cuts: made, torn: false, peeled: false };
      loop.excuse(900);
      return made.map(({ info }) => info);
    },
    /** A pessoa desistiu da câmera: o mundo volta. */
    close() {
      aim.corners = null;
      if (source && !birth) heading = 1;
    },
    add: (saved: Saved) => void (keepNew(saved), mix(true)),
    remove(id: number) {
      const at = herd.findIndex(({ info }) => info.id === id);
      if (at < 0) return;
      const [{ mesh, beast }] = herd.splice(at, 1);
      burst(beast.x, beast.y + beast.size / 2, beast.z, inks.stroke, 9);
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.dispose();
      if (held?.one.beast === beast) held = null;
      mix();
    },
    change(id: number, gait: Gait) {
      const one = herd.find(({ info }) => info.id === id);
      if (!one) return;
      one.info.gait = one.beast.gait = gait;
      one.body = createBody(one.info.bones, one.info.ratio, gait);
      Object.assign(one.beast, { goal: null, rest: 0.4, lean: 0, friend: null, vy: 1, joy: 1 });
      if (gait === "swim") one.beast.goal = { x: one.beast.x, y: 0, z: land.sea[0] };
      else if (one.beast.z > land.field[1]) one.beast.goal = { x: one.beast.x, y: gait === "fly" ? land.sky[0] : 0, z: land.field[1] - 0.1 };
    },
    greet(id: number) {
      const one = herd.find(({ info }) => info.id === id);
      if (one) cheer(one.beast);
      return !!one;
    },
    paint(dark: boolean) {
      night_ = dark;
      sky.intensity = dark ? 1.5 : 1.9;
      mix();
    },
    dock(part: number) {
      dock = part;
      lens();
    },
    look(x: number, y: number) {
      [nudge.wantX, nudge.wantY] = [(x / width - 0.5) * 2, (0.5 - y / height) * 2];
    },
    press(x: number, y: number) {
      if (busy()) return false;
      const one = under(x, y);
      if (one) held = { one, x, y, moved: 0, since: clock };
      return !!one;
    },
    drag(x: number, y: number, seconds: number) {
      if (!held) return;
      held.moved += Math.hypot(x - held.x, y - held.y);
      [held.x, held.y] = [x, y];
      if (held.moved < 9) return;
      const { beast } = held.one;
      const to = flatHit(x, y, new T.Plane(new T.Vector3(0, 0, 1), -beast.z));
      if (!to) return;
      beast.held = true;
      const [nx, ny] = [clamp(to.x, -land.wide, land.wide), clamp(to.y - beast.size * 0.8, 0, 2)];
      beast.vx += ((nx - beast.x) / Math.max(0.008, seconds) - beast.vx) * 0.35;
      beast.vy += ((ny - beast.y) / Math.max(0.008, seconds) - beast.vy) * 0.35;
      [beast.x, beast.y] = [nx, ny];
      if (Math.abs(beast.vx) > 0.15) beast.way = beast.vx > 0 ? 1 : -1;
    },
    /** Solta. Diz o que foi: um toque em alguém, um arrasto, ou um chamado no chão. */
    lift(x: number, y: number): { id: number } | "moved" | "called" | null {
      if (busy()) return drop(), null;
      if (held) {
        const { one, moved } = held;
        drop();
        if (moved > 9) return "moved";
        cheer(one.beast);
        return { id: one.info.id };
      }
      const to = flatHit(x, y, new T.Plane(new T.Vector3(0, 1, 0), 0));
      if (!to || to.z < -1.2 || to.z > 2 || !herd.length) return null;
      burst(to.x, 0.05, clamp(to.z, -0.6, 1.5), inks.stroke, 6);
      call(herd.map(({ beast }) => beast), to, land);
      return "called";
    },
    /** Para o raio X: cada bicho na tela, com as juntas dele. Vale desde a folha: lidas no próprio papel, elas se dobram junto com ele. */
    seen() {
      const shown = () => ({ x: ((spot.x + 1) / 2) * width, y: ((1 - spot.y) / 2) * height });
      return herd
        .filter((one) => one.birth || open >= 1)
        .map((one) => {
          const { beast, body, info, mesh, at } = one;
          const place = ([u, v]: readonly [number, number]) => {
            const point = (Math.round(clamp(v) * MESH) * (MESH + 1) + Math.round(clamp(u) * MESH)) * 3;
            mesh.localToWorld(spot.set(at[point], at[point + 1], at[point + 2])).project(camera);
            return shown();
          };
          const goalOf = ({ x, y, z }: { x: number; y: number; z: number }) => (spot.set(x, Math.max(0, y), z).project(camera), shown());
          return { id: info.id, gait: beast.gait, box: boxOf(one), middle: place(info.bones.middle), limbs: body.limbs.map(({ root, tip, role }) => ({ role, root: place(root), tip: place(tip) })), goal: beast.goal && goalOf(beast.goal), round: body.round };
        });
    },
    get open() {
      return open;
    },
    get corners() {
      return aim.corners;
    },
    stop() {
      loop.stop();
      unsize();
      scenery.stop();
      scene.traverse((node) => {
        if (!(node instanceof T.Mesh)) return;
        node.geometry.dispose();
        (node.material.map as T.Texture | null)?.dispose();
        node.material.dispose();
      });
      empty.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
export type World = ReturnType<typeof mountWorld>;

/** A câmera de verdade, no mundo em que a folha está deitada no chão. */
function standAt({ corners, focal }: Pose) {
  const [a, b, c, d] = corners.map((one) => new T.Vector3(...one));
  const middle = a.clone().add(b).add(c).add(d).divideScalar(4);
  const x = b.clone().sub(a).add(c).sub(d).normalize();
  const z = d.clone().sub(a).add(c).sub(b);
  z.addScaledVector(x, -z.dot(x)).normalize();
  const y = z.clone().cross(x);
  const inverse = new T.Matrix4().makeBasis(x, y, z).setPosition(middle).invert();
  const [at, turn, size] = [new T.Vector3(), new T.Quaternion(), new T.Vector3()];
  inverse.decompose(at, turn, size);
  return { at, turn, fov: (2 * Math.atan(0.5 / focal) * 180) / Math.PI };
}
