import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { bare, createLoop, onSize } from "../loop";
import { shapeOf, type Clay } from "./clay";
import { breakUp, FOOT, NONE, RIM, type Fracture, type Point, type Shard } from "./fracture";
import { createGlaze, type Skin } from "./glaze";
import { shardMesh, thread } from "./mesh";
import { spread, type Box, type Spot } from "./table";

export type Inks = { table: string; gold: string; sun: string; sky: string; shade: string; bright: number; fill: number; shine: number };
export type Phase = "whole" | "falling" | "loose" | "done";
type Options = {
  inks: Inks;
  still: boolean;
  seed: number;
  /** Onde os botões começam, em pixels a partir do topo. */
  foot(): number;
  /** Textos e botões por cima da mesa: nenhum caco descansa debaixo deles. */
  walls(): Box[];
  onPhase(phase: Phase, left: number): void;
  onTap(loud: number): void;
  onCrash(): void;
  onLand(big: number, loud: number, side: number): void;
  onLift(side: number): void;
  onJoin(step: number, side: number): void;
  onWhole(): void;
};

const TIP = 0.95;
const COUNT = { wide: 11, tall: 9 };
/** A esta distância do lugar o caco encaixa sozinho; ao soltar, a folga é maior. */
const CATCH = 0.24;
const FORGIVE = 0.7;
const ease = (part: number) => part * part * (3 - 2 * part);
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

type Move = { at: number; long: number; wait: number; from: T.Vector3; turn: T.Quaternion; arc: number; twist: T.Vector3; landed: number };
type Piece = {
  shard: Shard;
  mesh: T.Mesh;
  /** O centro dele no vaso. */
  seat: T.Vector3;
  angle: number;
  big: number;
  rest: T.Vector3;
  lie: T.Quaternion;
  state: "fly" | "rest" | "held" | "home";
  move: Move | null;
  joined: boolean;
  drift: number;
  /** O espaço que ele toma deitado. */
  /** Meia largura e meia profundidade dele deitado. */
  far: number;
  deep: number;
};
type Gold = { a: number; b: number; lines: { mesh: T.Mesh<ReturnType<typeof thread>>; steps: number }[]; born: number | null };

/** A mesa do conserto: o vaso, os cacos em volta e o ouro. */
export function mountWorkshop(host: HTMLElement, { inks, still, seed: first, foot, walls, ...told }: Options) {
  const renderer = new T.WebGLRenderer({ antialias: devicePixelRatio < 2 && !bare(), powerPreference: "high-performance" });
  host.append(renderer.domElement);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NoToneMapping;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(26, 1, 1, 90);
  // O reflexo do ateliê no ouro e no esmalte. Sem placa de vídeo, só preparar esse reflexo trava a tela por mais de um segundo.
  const mirror = () => {
    const [room, maker] = [new RoomEnvironment(), new T.PMREMGenerator(renderer)];
    const made = maker.fromScene(room, 0.03);
    maker.dispose();
    room.dispose();
    return made;
  };
  const around = bare() ? null : mirror();
  scene.environment = around?.texture ?? null;
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  const sky = new T.HemisphereLight();
  const floor = new T.Mesh(new T.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new T.MeshLambertMaterial());
  floor.receiveShadow = true;
  const vase = new T.Group();
  scene.add(sun, sun.target, sky, floor, vase);

  const glazed = new T.MeshStandardMaterial({ metalness: 1, roughness: 1 });
  const inner = new T.MeshStandardMaterial({ metalness: 0, roughness: 0.3 });
  const raw = new T.MeshStandardMaterial({ metalness: 0, roughness: 0.95 });
  const gold = new T.MeshStandardMaterial({ metalness: around ? 1 : 0.3, roughness: 0.24 });
  const hint = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const skins = [glazed, inner, raw];
  const paint = (next: Inks) => {
    (floor.material as T.MeshLambertMaterial).color.set(next.table);
    scene.background = new T.Color(next.table);
    sun.color.set(next.sun);
    sun.intensity = next.bright;
    sky.color.set(next.sky);
    sky.groundColor.set(next.shade);
    sky.intensity = next.fill * (around ? 1 : 1.9);
    scene.environmentIntensity = next.shine;
    gold.color.set(next.gold);
    gold.emissive.set(next.gold);
    gold.emissiveIntensity = 0.12;
    hint.color.set(next.gold);
  };
  paint(inks);

  let clay: Clay = shapeOf(first);
  let skin: Skin;
  let intact: T.Mesh;
  let base: T.Mesh | null = null;
  let broken: Fracture | null = null;
  let pieces: Piece[] = [];
  let golds: Gold[] = [];
  let outline: T.Mesh | null = null;
  let seed = first;
  let breaks = 0;
  let phase: Phase = "whole";
  let clock = 0;
  /** O giro do vaso no prato, e para onde ele vai. */
  let [spin, goal] = [0, 0];
  let fall: { since: number; way: T.Vector3; until: number; ready: number } | null = null;
  let risen = 1;
  let held: { piece: Piece; x: number; y: number; since: number; raise: number } | null = null;
  let turning = false;
  let glow = 0;
  let [width, height, free] = [1, 1, 1];
  let level = 0;
  let quiet = 0;
  let born = 0;
  /** Quanto a câmera está perto, de 0 a 1. */
  let close = 1;
  /** Quanto a câmera precisou se afastar para os cacos caberem. */
  let afar = 1;
  /** Até quando, no relógio da cena, os botões ainda podem estar mudando de lugar. */
  let fresh = 0;
  let seen = "";

  const ray = new T.Raycaster();
  const flat = new T.Plane();
  const aim = (x: number, y: number) => ray.setFromCamera(new T.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
  const Y = new T.Vector3(0, 1, 0);
  const [spot, other, turn, lean] = [new T.Vector3(), new T.Vector3(), new T.Quaternion(), new T.Quaternion()];
  const left = () => pieces.filter(({ state }) => state !== "home").length;
  const say = (next = phase) => told.onPhase((phase = next), next === "loose" ? left() : 0);
  const sideOf = (at: T.Vector3) => clamp(at.x / 3, -0.8, 0.8);

  const clear = () => {
    for (const { mesh } of pieces) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    for (const { lines } of golds) for (const { mesh } of lines) mesh.geometry.dispose();
    outline?.geometry.dispose();
    base?.geometry.dispose();
    vase.clear();
    [pieces, golds, outline, base, broken, held] = [[], [], null, null, null, null];
  };
  const solid = (geometry: T.BufferGeometry) => {
    const mesh = new T.Mesh(geometry, skins);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const set = (next: number) => {
    clear();
    if (intact) {
      scene.remove(intact);
      intact.geometry.dispose();
      skin.stop();
    }
    [seed, breaks, born] = [next, 0, clock];
    clay = shapeOf(seed);
    skin = createGlaze(clay, seed);
    Object.assign(glazed, { map: skin.colour, roughnessMap: skin.shine, metalnessMap: skin.shine });
    glazed.needsUpdate = true;
    inner.color.set(skin.look.deep);
    raw.color.set(skin.look.clay);
    const top = Array.from({ length: 65 }, (_, at): Point => [clay.around * (1 - at / 64), clay.tall]);
    intact = solid(shardMesh(clay, { line: [[0, 0], [clay.around, 0], ...top], sides: [NONE, NONE, ...top.slice(1).map(() => RIM), NONE], middle: [0, 0] }, true));
    vase.add(intact);
    spin = goal = 0.3;
    fall = null;
    vase.position.set(0, 0, 0);
    vase.quaternion.setFromAxisAngle(Y, spin);
    arrange();
    say("whole");
    quiet = 0;
  };

  /** Onde cada caco descansa: pontos espalhados na parte da tela que sobra, e o pé deles na mesa. */
  const slots = (count: number) => {
    const tall = width / free < 0.95;
    const spots: [number, number][] = [];
    if (tall) {
      const rows = Math.ceil(count / 3);
      for (let at = 0; at < count; at++) {
        const row = Math.floor(at / 3);
        const inRow = Math.min(3, count - row * 3);
        spots.push([width * ((at % 3) + 0.5 + (row % 2 ? 0.1 : -0.1)) * (1 / inRow), free * (0.63 + (0.33 * (row + 0.3)) / rows)]);
      }
    } else {
      // De cada lado do vaso, e alguns na frente.
      const front = count - Math.floor(count / 2.6) * 2;
      for (let at = 0; at < front; at++) spots.push([width * (0.5 + (at - (front - 1) / 2) * 0.13), free * 0.93]);
      const side = (count - front) / 2;
      for (const way of [-1, 1]) for (let at = 0; at < side; at++) spots.push([width / 2 + way * Math.min(width * 0.46, free * 0.98) * (at % 2 ? 0.94 : 0.56), free * (0.5 + 0.4 * (Math.floor(at / 2) / Math.max(1, Math.ceil(side / 2) - 1)))]);
    }
    return spots.map(([x, y]): Spot => ({ x, y }));
  };
  const settle = () => {
    const spots = slots(pieces.length);
    const rest = [...pieces].sort((a, b) => a.drift - b.drift);
    // Cada um vai para o lado para onde voou.
    const order = spots.sort((a, b) => a.x - b.x || a.y - b.y);
    const starts: Spot[] = [];
    rest.forEach((piece, at) => {
      const normal = clay.normal(piece.shard.middle);
      const random = Math.sin(at * 12.9898 + seed * 78.233 + breaks) * 0.5;
      // A parte de cima do caco aponta para longe, e a face pintada, para cima e para quem olha.
      const out = new T.Vector3(normal.x, normal.y, normal.z);
      const up = Y.clone().addScaledVector(out, -out.y).normalize();
      const from = new T.Matrix4().makeBasis(up.clone().cross(out), up, out);
      const face = new T.Vector3(random * 0.2, 1, 0.34).normalize();
      const away = new T.Vector3(random, 0, -1).addScaledVector(face, -new T.Vector3(random, 0, -1).dot(face)).normalize();
      const onto = new T.Matrix4().makeBasis(away.clone().cross(face), away, face);
      piece.lie.setFromRotationMatrix(onto.multiply(from.invert()));
      const shape = piece.mesh.geometry.attributes.position;
      let low = Infinity;
      let [far, deep] = [0, 0];
      for (let index = 0; index < shape.count; index++) {
        spot.fromBufferAttribute(shape, index).applyQuaternion(piece.lie);
        [low, far, deep] = [Math.min(low, spot.y), Math.max(far, Math.abs(spot.x)), Math.max(deep, Math.abs(spot.z))];
      }
      Object.assign(piece, { far, deep });
      piece.rest.y = -low + 0.004;
      starts.push(order[at]);
    });
    // Tudo na tela, em pixels: o que está atrás do vaso, ou debaixo de um texto, ninguém acha.
    const on = (piece: Piece, { x, y }: Spot, to: T.Vector3) => {
      aim(x, y);
      return ray.ray.intersectPlane(flat.set(Y, -piece.rest.y), to);
    };
    const tilt = Math.asin(clamp(-camera.getWorldDirection(other).y, 0, 1));
    const reach = (at: number, where: Spot) => {
      const piece = rest[at];
      const away = on(piece, where, spot) ? -spot.applyMatrix4(camera.matrixWorldInverse).z : camera.position.length();
      const each = height / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, away));
      return [piece.far * each, (piece.deep * Math.sin(tilt) + piece.rest.y * Math.cos(tilt)) * each] as const;
    };
    const { spots: found, fits } = spread(starts, reach, [...walls(), vaseBox()], { left: 8, top: 60, right: width - 8, bottom: height - 10 });
    rest.forEach((piece, at) => {
      if (on(piece, found[at], spot)) piece.rest.set(spot.x, piece.rest.y, spot.z);
    });
    return fits;
  };
  /** O lugar do vaso de pé na tela, da boca até a mesa. */
  const vaseBox = (): Box => {
    const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    const round = clay.wide * 0.5;
    for (const x of [-round, round])
      for (const [y, z] of [[clay.high, -round], [clay.high, round], [clay.high * 0.4, round], [0, clay.ring]] as const) {
        spot.set(x, y, z).project(camera);
        const [sx, sy] = [((spot.x + 1) / 2) * width, ((1 - spot.y) / 2) * height];
        Object.assign(box, { left: Math.min(box.left, sx), right: Math.max(box.right, sx), top: Math.min(box.top, sy), bottom: Math.max(box.bottom, sy) });
      }
    return box;
  };

  /** De perto com o vaso inteiro, de longe com os cacos na mesa. */
  const lens = (close: number, roomy = afar) => {
    const tall = width / free < 0.95;
    const [top, pitch] = [64, tall ? 0.72 : 0.58];
    // Quantas unidades do vaso cabem na altura livre: em pé, a metade de baixo é dos cacos.
    const wide = Math.max(tall ? (clay.high + 0.5) / 0.5 : (clay.high + 0.5) * 1.5, (clay.wide * (tall ? 3.3 : 2.5) * free) / width) * roomy;
    const tight = Math.max((clay.high + 0.9) * 1.12, (clay.wide * 2.9 * free) / width);
    const span = wide + (tight - wide) * close;
    const room = free - top;
    const far = (span * (height / room)) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    camera.aspect = width / height;
    const middle = (clay.high + 0.35 - span / 2) * (1 - close) + clay.high * 0.44 * close;
    camera.position.set(0, middle + Math.sin(pitch) * far, Math.cos(pitch) * far);
    camera.lookAt(0, middle, 0);
    camera.setViewOffset(width, height, 0, height / 2 - (top + room / 2), width, height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const reach = wide * Math.max(1, width / free) * 0.62 + 0.6;
    sun.position.set(-reach * 0.75, reach * 1.25, reach * 0.55);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 3.4 });
    sun.shadow.camera.updateProjectionMatrix();
  };
  const place = () => JSON.stringify(walls().map(({ left, top, right }) => [left, top, right].map((one) => Math.round(one / 8))));
  const arrange = () => {
    seen = place();
    free = clamp(foot(), height * 0.45, height);
    // Os lugares dos cacos são os da câmera aberta, esteja ela como estiver.
    afar = 1;
    lens(0);
    // Se os cacos não cabem entre o vaso e os textos, a câmera se afasta até caberem.
    while (pieces.length && !settle() && afar < 2.2) lens(0, (afar *= 1.07));
    host.dataset.spread = afar < 2.2 ? "clear" : "tight";
    lens(ease(close));
  };

  const homeOf = ({ seat, joined, shard }: Piece, to: T.Vector3) => {
    to.copy(seat);
    // Um caco sem vizinho flutua um pouco para fora, à espera dele.
    if (!joined) {
      const normal = clay.normal(shard.middle);
      to.addScaledVector(other.set(normal.x, normal.y, normal.z), 0.07 + (still ? 0 : Math.sin(clock * 2 + seat.y * 5) * 0.018));
    }
    return to.applyQuaternion(vase.quaternion).add(vase.position);
  };
  const start = (piece: Piece, long: number, arc: number, wait = 0, twist = new T.Vector3()) => (piece.move = { at: -wait, long: still ? 0.001 : long, wait, from: piece.mesh.position.clone(), turn: piece.mesh.quaternion.clone(), arc, twist, landed: 0 });

  const push = (x: number) => {
    if (fall || (phase !== "whole" && phase !== "done")) return;
    if (phase === "done" && broken) {
      // O ouro de antes vira parte da pele do vaso, e ele cai inteiro outra vez.
      skin.scar(broken.seams);
      clear();
      vase.add(intact);
    }
    breaks++;
    goal = spin;
    // Cai para longe do dedo, e um pouco para a frente.
    const way = new T.Vector3(x < width / 2 ? 1 : -1, 0, 0.45).normalize();
    let until = Math.PI / 2;
    let touch = clay.belly;
    for (let part = 0.12; part < 1; part += 0.01) {
      const at = clay.at([0, part * clay.tall]);
      const reach = Math.hypot(at.x, at.z) - clay.ring;
      if (reach > 0.02 && Math.atan2(at.y, reach) < until) [until, touch] = [Math.atan2(at.y, reach), part * clay.tall];
    }
    const facing = Math.atan2(way.x, way.z) - spin;
    broken = breakUp(clay, [((((facing / (Math.PI * 2)) % 1) + 1) % 1) * clay.around, Math.max(clay.foot + 0.3, touch)], width / free < 0.95 ? COUNT.tall : COUNT.wide, seed * 101 + breaks * 17);
    fall = { since: clock, way, until, ready: 0 };
    say("falling");
    told.onTap(0.34);
  };
  /** Os cacos são feitos enquanto o vaso tomba, um por quadro: assim a queda não engasga. */
  const prepare = (all = false) => {
    if (!fall || !broken) return;
    const { shards } = broken;
    do {
      if (fall.ready > shards.length) return;
      if (fall.ready === shards.length) base = solid(shardMesh(clay, broken.foot, true));
      else {
        const shard = shards[fall.ready];
        const at = clay.at(shard.middle, 0.5);
        const geometry = shardMesh(clay, shard).translate(-at.x, -at.y, -at.z);
        const mean = (clay.around * (clay.tall - clay.foot)) / shards.length;
        const size = new T.Box3().setFromBufferAttribute(geometry.attributes.position as T.BufferAttribute).getSize(new T.Vector3());
        pieces.push({ shard, mesh: solid(geometry), seat: new T.Vector3(at.x, at.y, at.z), angle: (shard.middle[0] / clay.around) * Math.PI * 2, big: size.length() / Math.sqrt(mean * 2), rest: new T.Vector3(), lie: new T.Quaternion(), state: "fly", move: null, joined: false, drift: 0, far: 0, deep: 0 });
      }
      fall.ready++;
    } while (all);
  };
  const shatter = () => {
    prepare(true);
    vase.remove(intact);
    vase.add(base!);
    for (const piece of pieces) {
      piece.mesh.position.copy(piece.seat).applyQuaternion(vase.quaternion).add(vase.position);
      piece.mesh.quaternion.copy(vase.quaternion);
      piece.drift = piece.mesh.position.x + Math.sin(piece.angle * 7) * 0.4;
      scene.add(piece.mesh);
    }
    arrange();
    for (const piece of pieces) {
      const far = piece.mesh.position.distanceTo(piece.rest);
      start(piece, 0.42 + far * 0.1, 0.35 + Math.abs(Math.sin(piece.angle * 3)) * 0.55, 0, new T.Vector3(Math.sin(piece.angle * 5), Math.sin(piece.angle * 2), Math.cos(piece.angle * 4)).multiplyScalar(2.6));
    }
    golds = broken!.seams.map(({ a, b, line }) => ({
      a,
      b,
      born: null,
      lines: [0, 1].map((deep) => {
        const mesh = new T.Mesh(thread(clay, line, deep ? 0.034 : 0.047, { deep }), gold);
        mesh.geometry.setDrawRange(0, 0);
        mesh.castShadow = false;
        vase.add(mesh);
        return { mesh, steps: mesh.geometry.whole / mesh.geometry.each };
      }),
    }));
    risen = 0;
    lean.copy(vase.quaternion);
    spot.copy(vase.position);
    rise.copy(spot);
    fall = null;
    glow = 0;
    fresh = clock + 0.5;
    told.onCrash();
    say("loose");
  };
  const rise = new T.Vector3();

  const hintAt = (piece: Piece | null) => {
    if (outline) {
      vase.remove(outline);
      outline.geometry.dispose();
      outline = null;
    }
    if (!piece) return;
    outline = new T.Mesh(thread(clay, piece.shard.line, 0.02, { closed: true }), hint);
    vase.add(outline);
  };
  const face = (piece: Piece) => {
    const turnTo = -piece.angle;
    goal = spin + Math.atan2(Math.sin(turnTo - spin), Math.cos(turnTo - spin));
  };
  const mount = (piece: Piece) => {
    hintAt(null);
    face(piece);
    start(piece, piece.state === "held" ? 0.2 : 0.8, piece.state === "held" ? 0 : 0.5);
    piece.state = "home";
    say();
  };
  /** O caco chegou: o barro encosta, e o ouro corre pelas emendas que já têm os dois lados. */
  const seal = (piece: Piece) => {
    const at = pieces.indexOf(piece);
    const here = (which: number) => which === FOOT || (pieces[which].state === "home" && !pieces[which].move);
    let fresh = false;
    for (const seam of golds) {
      if (seam.born !== null || (seam.a !== at && seam.b !== at) || !here(seam.a) || !here(seam.b)) continue;
      seam.born = clock;
      fresh = true;
      for (const which of [seam.a, seam.b]) if (which !== FOOT) pieces[which].joined = true;
    }
    told.onJoin(pieces.length - 1 - left(), sideOf(piece.mesh.position));
    if (!fresh || left()) return;
    if (pieces.some(({ move }) => move)) return;
    glow = 1;
    told.onWhole();
    say("done");
  };

  const step = (seconds: number) => {
    let busy = false;
    const near = phase === "whole" || phase === "done" ? 1 : 0;
    if (close !== near) {
      close = still ? near : clamp(close + Math.sign(near - close) * (seconds / (near ? 1.6 : 0.8)), 0, 1);
      lens(ease(close));
      busy = true;
    }
    const grow = Math.min(1, (clock - born) / 0.6);
    intact.scale.setScalar(still ? 1 : 0.94 + 0.06 * ease(grow));
    busy ||= grow < 1;
    if (fall) {
      prepare();
      const part = Math.min(1, (clock - fall.since) / (still ? 0.25 : TIP));
      // Equilíbrio, demora e queda: o começo quase não se nota.
      const angle = fall.until * (Math.exp(part * 4.2) - 1) / (Math.exp(4.2) - 1);
      const axis = new T.Vector3(fall.way.z, 0, -fall.way.x);
      turn.setFromAxisAngle(axis, angle);
      const edge = fall.way.clone().multiplyScalar(clay.ring);
      vase.quaternion.setFromAxisAngle(Y, spin).premultiply(turn);
      vase.position.copy(edge).sub(edge.clone().applyQuaternion(turn));
      if (part >= 1) shatter();
      busy = true;
    } else {
      if (risen < 1) {
        // O pé volta a ficar de pé, balançando até parar.
        risen = Math.min(1, risen + seconds / (still ? 0.01 : 1.15));
        const part = ease(Math.min(1, risen * 1.7));
        turn.setFromAxisAngle(Y, spin);
        vase.quaternion.copy(lean).slerp(turn, part);
        const sway = Math.sin(risen * 19) * (1 - risen) ** 2 * 0.28 * part;
        vase.quaternion.multiply(turn.setFromAxisAngle(other.set(1, 0, 0), sway));
        vase.position.copy(rise).multiplyScalar(1 - part);
        vase.position.y = Math.max(0, rise.y * (1 - part)) + Math.sin(Math.min(1, risen * 1.7) * Math.PI) * 0.25 + Math.abs(sway) * clay.ring * 0.8;
        busy = true;
      } else {
        if (phase === "done" && !turning && !still) goal += seconds * 0.22;
        const gap = goal - spin;
        if (Math.abs(gap) > 0.0004) {
          spin += gap * (still ? 1 : 1 - Math.exp(-seconds * (turning ? 22 : 7)));
          busy = true;
        }
        vase.quaternion.setFromAxisAngle(Y, spin);
        vase.position.set(0, 0, 0);
      }
    }
    for (const piece of pieces) {
      const { mesh, move } = piece;
      if (piece.state === "held" && held) {
        const since = clock - held.since;
        homeOf(piece, spot);
        // Um plano de frente para a câmera, que passa pelo lugar do caco.
        aim(held.x, held.y - held.raise);
        const plane = new T.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(other).clone().negate(), spot);
        const to = ray.ray.intersectPlane(plane, new T.Vector3()) ?? spot;
        const away = to.distanceTo(spot);
        // Perto do lugar, ele puxa de leve.
        if (away < FORGIVE) to.lerp(spot, (1 - away / FORGIVE) ** 2 * 0.55);
        mesh.position.lerp(to, still ? 1 : 1 - Math.exp(-seconds * 20));
        mesh.quaternion.slerp(vase.quaternion, still ? 1 : 1 - Math.exp(-seconds * 9));
        hint.opacity = 0.35 + 0.6 * Math.max(0, 1 - away / 1.6);
        busy = true;
        if (since > 0.22 && Math.abs(goal - spin) < 0.25 && mesh.position.distanceTo(spot) < CATCH) {
          held = null;
          mount(piece);
        }
        continue;
      }
      const home = piece.state === "home";
      const to = home ? homeOf(piece, spot) : piece.rest;
      const pose = home ? vase.quaternion : piece.lie;
      if (!move) {
        mesh.position.lerp(to, home ? 1 : 1 - Math.exp(-seconds * 9));
        mesh.quaternion.slerp(pose, home ? 1 : 1 - Math.exp(-seconds * 9));
        busy ||= (home && !piece.joined) || mesh.position.distanceToSquared(to) > 1e-5;
        continue;
      }
      busy = true;
      move.at += seconds;
      const part = clamp(move.at / move.long, 0, 1);
      if (piece.state === "fly") {
        // Pulo, pouso e uma quicada curta.
        const after = Math.max(0, move.at - move.long);
        const hop = Math.min(1, after / 0.17);
        mesh.position.lerpVectors(move.from, to, 1 - (1 - part) ** 1.5);
        mesh.position.y = (move.from.y * (1 - part) + to.y * part) + Math.sin(part * Math.PI) * move.arc + Math.sin(hop * Math.PI) * 0.055 * move.arc;
        mesh.quaternion.slerpQuaternions(move.turn, pose, ease(part));
        const wild = Math.sin(part * Math.PI) ** 2 + Math.sin(hop * Math.PI) * 0.06;
        mesh.quaternion.premultiply(turn.setFromAxisAngle(other.copy(move.twist).normalize(), wild * move.twist.length() * 0.5));
        if (part >= 1 && !move.landed) {
          move.landed = 1;
          told.onLand(piece.big, 0.34, sideOf(mesh.position));
        }
        if (hop >= 1) {
          if (!still) told.onLand(piece.big, 0.12, sideOf(mesh.position));
          Object.assign(piece, { move: null, state: "rest" });
        }
        continue;
      }
      const soft = ease(part);
      mesh.position.lerpVectors(move.from, to, soft);
      // Vai por cima e pela frente, sem atravessar o vaso.
      if (move.arc) mesh.position.add(other.set(0, 0.35, 1).multiplyScalar(Math.sin(part * Math.PI) * move.arc));
      mesh.quaternion.slerpQuaternions(move.turn, pose, ease(Math.min(1, part * 1.25)));
      if (part < 1) continue;
      piece.move = null;
      if (home) seal(piece);
    }
    for (const seam of golds) {
      if (seam.born === null) continue;
      const part = still ? 1 : Math.min(1, (clock - seam.born) / 1.1);
      for (const { mesh, steps } of seam.lines) mesh.geometry.setDrawRange(0, Math.ceil(ease(part) * steps) * mesh.geometry.each);
      busy ||= part < 1;
    }
    glow = Math.max(0, glow - seconds / 2.6);
    gold.emissiveIntensity = 0.12 + Math.sin(glow * Math.PI) * 0.5;
    return busy || glow > 0;
  };

  const size = () => {
    renderer.setPixelRatio(Math.min(2, devicePixelRatio) * [1, 0.75, 0.55][level]);
    renderer.setSize(width, height, false);
  };
  set(first);
  const unsize = onSize(host, (wide, high) => {
    [width, height] = [wide, high];
    size();
    arrange();
    quiet = 0;
  });
  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = Math.min(2, next);
      sun.shadow.mapSize.setScalar(bare() ? 512 : level > 1 ? 1024 : 2048);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      size();
      quiet = 0;
    },
    step(seconds) {
      clock += seconds;
      // O botão de depois da queda é outro, e maior: os cacos contam com ele antes de alguém pegar o primeiro.
      if (!fall && !held && (Math.abs(clamp(foot(), height * 0.45, height) - free) > 6 || (clock < fresh && place() !== seen))) {
        arrange();
        quiet = 0;
      }
      quiet = step(seconds) ? 0 : quiet + 1;
      if (quiet < 3) renderer.render(scene, camera);
    },
  });

  const overVase = (x: number, y: number) => {
    aim(x, y);
    const solids = vase.children.filter((one) => one === intact || one === base);
    return ray.intersectObjects([...solids, ...pieces.filter(({ state }) => state === "home").map(({ mesh }) => mesh)], false).length > 0;
  };
  return {
    paint(next: Inks) {
      paint(next);
      quiet = 0;
    },
    get phase() {
      return phase;
    },
    overVase,
    push,
    /** O caco debaixo do dedo, com a folga que um dedo precisa. */
    pick(x: number, y: number, slack: number) {
      if (phase !== "loose") return false;
      aim(x, y);
      const ready = pieces.filter(({ state }) => state === "rest" || state === "fly");
      const hit = ray.intersectObjects(ready.map(({ mesh }) => mesh), false)[0];
      let best = ready.find(({ mesh }) => mesh === hit?.object);
      let least = slack;
      if (!best)
        for (const piece of ready) {
          spot.copy(piece.mesh.position).project(camera);
          const away = Math.hypot(((spot.x + 1) / 2) * width - x, ((1 - spot.y) / 2) * height - y);
          if (away < least) [best, least] = [piece, away];
        }
      if (!best) return false;
      return { lift: (raise: number) => {
        held = { piece: best, x, y, since: clock, raise };
        Object.assign(best, { state: "held", move: null });
        hintAt(best);
        face(best);
        told.onLift(sideOf(best.mesh.position));
        quiet = 0;
      }, fly: () => {
        told.onLift(sideOf(best.mesh.position));
        mount(best);
        quiet = 0;
      } };
    },
    drag(x: number, y: number) {
      if (held) Object.assign(held, { x, y });
    },
    /** Solto perto do lugar, encaixa. Longe, volta para a mesa. */
    drop() {
      if (!held) return;
      const { piece } = held;
      held = null;
      if (piece.mesh.position.distanceTo(homeOf(piece, spot)) < FORGIVE) return mount(piece);
      hintAt(null);
      piece.state = "rest";
      told.onLand(piece.big, 0.1, 0);
    },
    /** O próximo caco vai sozinho: para quem usa teclado, ou não quer arrastar. */
    next() {
      if (phase !== "loose" || risen < 1) return;
      const waiting = pieces.filter(({ state }) => state === "rest");
      const touches = (piece: Piece) => golds.some(({ a, b }) => [a, b].includes(pieces.indexOf(piece)) && [a, b].some((which) => which === FOOT || pieces[which].state === "home"));
      const [best] = waiting.sort((a, b) => Number(touches(b)) - Number(touches(a)) || a.seat.y - b.seat.y);
      if (!best) return;
      told.onLift(sideOf(best.mesh.position));
      mount(best);
      quiet = 0;
    },
    turn(by: number, holding: boolean) {
      if (fall || held) return;
      turning = holding;
      goal += by;
      quiet = 0;
    },
    fresh: set,
    /** Uma foto quadrada do vaso, só ele na mesa. */
    shot() {
      const side = 1200;
      const lens = camera.clone();
      const far = (clay.high * 1.62) / (2 * Math.tan((lens.fov * Math.PI) / 360));
      lens.clearViewOffset();
      lens.aspect = 1;
      lens.position.set(0, clay.high * 0.47 + Math.sin(0.3) * far, Math.cos(0.3) * far);
      lens.lookAt(0, clay.high * 0.47, 0);
      lens.updateProjectionMatrix();
      renderer.setPixelRatio(1);
      renderer.setSize(side, side, false);
      renderer.render(scene, lens);
      const sheet = Object.assign(document.createElement("canvas"), { width: side, height: side });
      sheet.getContext("2d")!.drawImage(renderer.domElement, 0, 0);
      size();
      renderer.render(scene, camera);
      return sheet;
    },
    stop() {
      loop.stop();
      unsize();
      clear();
      intact.geometry.dispose();
      skin.stop();
      around?.dispose();
      for (const one of [...skins, gold, hint]) one.dispose();
      floor.geometry.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
export type Workshop = ReturnType<typeof mountWorkshop>;
