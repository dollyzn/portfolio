import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { bare, createLoop, onSize } from "../loop";
import { PLANK, STEP_WIDE } from "./bridge";
import { leanOn, MOST, roomOf, SIZE, type Fall, type Spot, type Tile } from "./path";

export type Inks = { table: string; tile: string; dot: string; lit: string; wood: string; sun: string; sky: string; shade: string; bright: number; fill: number };
/** Um som por peça: quem ouve é o dono do experimento. */
type Options = { inks: Inks; still: boolean; /** O pé da tela que os botões cobrem, de 0 a 1. */ foot(): number; /** Em que semicolcheia a queda está. Vazio se nada cai. */ beat(): number | null };

/** Uma semicolcheia, em segundos. */
export const STEP = 0.132;
/** Nascer e levantar de novo, em segundos. */
const GROW = 0.32;
const RISE = 0.34;
const KINDS = 6;
const DOTS: readonly (readonly (readonly [number, number])[])[] = [
  [[0.5, 0.5]],
  [[0.26, 0.26], [0.74, 0.74]],
  [[0.24, 0.24], [0.5, 0.5], [0.76, 0.76]],
  [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
  [[0.28, 0.22], [0.72, 0.22], [0.28, 0.5], [0.72, 0.5], [0.28, 0.78], [0.72, 0.78]],
];

/** A frente de uma peça: duas metades com bolinhas e o risco no meio. */
function faceOf(kind: number, { tile, dot }: Inks) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 128, height: 256 });
  const paint = canvas.getContext("2d")!;
  paint.fillStyle = tile;
  paint.fillRect(0, 0, 128, 256);
  paint.fillStyle = dot;
  paint.fillRect(18, 125.5, 92, 5);
  for (const [half, which] of [[0, kind], [1, (kind * 2 + 1) % KINDS]])
    for (const [x, y] of DOTS[which]) {
      paint.beginPath();
      paint.arc(x * 128, half * 128 + y * 128, 11.5, 0, 7);
      paint.fill();
    }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** O quanto a peça já teria virado, em radianos, sem nada na frente. Em `until` segundos ela chega a `contact`. */
export function leanAt(time: number, until: number, contact: number, /** Quanto pode passar da horizontal, em um degrau que desce. */ past = 0) {
  if (time <= 0) return 0;
  const grow = contact / until ** 2;
  const end = Math.PI / 2 + past;
  const full = Math.sqrt(end / grow);
  if (time < full) return grow * time ** 2;
  // Uma quicada só, curta: só chega aqui quem cai direto na mesa.
  const after = time - full;
  return end - Math.abs(Math.sin(after * 17)) * Math.exp(-after * 15) * 0.13;
}

/** A mesa vista de cima, de lado, com todas as peças. */
export function mountTable(host: HTMLElement, { inks, still, foot, beat }: Options) {
  const renderer = new T.WebGLRenderer({ antialias: devicePixelRatio < 2 && !bare(), powerPreference: "high-performance" });
  host.append(renderer.domElement);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NoToneMapping;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 1, 1, 90);
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  const fill = new T.HemisphereLight();
  const floor = new T.Mesh(new T.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new T.MeshLambertMaterial());
  floor.receiveShadow = true;
  scene.add(sun, sun.target, fill, floor);

  const shape = new RoundedBoxGeometry(SIZE.thick, SIZE.tall, SIZE.wide, 2, 0.035).translate(0, SIZE.tall / 2, 0);
  const plain = new T.MeshStandardMaterial({ roughness: 0.42, metalness: 0 });
  const faces = Array.from({ length: KINDS }, () => new T.MeshStandardMaterial({ roughness: 0.38, metalness: 0 }));
  /** Um conjunto para cada desenho de bolinhas. A caixa tem seis lados: os dois primeiros são frente e costas. */
  const sets = faces.map((face) => {
    const mesh = new T.InstancedMesh(shape, [face, face, plain, plain, plain, plain], MOST);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MOST * 3).fill(1), 3);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  });
  // Os degraus e o tabuleiro da ponte: a mesma caixa, esticada.
  const timber = new T.MeshStandardMaterial({ roughness: 0.62, metalness: 0 });
  const block = new RoundedBoxGeometry(1, 1, 1, 1, 0.04).translate(0, -0.5, 0);
  const wood = new T.InstancedMesh(block, timber, MOST);
  wood.instanceMatrix.setUsage(T.DynamicDrawUsage);
  wood.castShadow = wood.receiveShadow = true;
  wood.frustumCulled = false;
  wood.count = 0;
  scene.add(wood);
  const lit = new T.Color();
  const white = new T.Color(1, 1, 1);
  const paint = (next: Inks) => {
    plain.color.set(next.tile);
    timber.color.set(next.wood);
    faces.forEach((face, kind) => {
      face.map?.dispose();
      face.map = faceOf(kind, next);
      face.needsUpdate = true;
    });
    (floor.material as T.MeshLambertMaterial).color.set(next.table);
    scene.background = new T.Color(next.table);
    sun.color.set(next.sun);
    sun.intensity = next.bright;
    fill.color.set(next.sky);
    fill.groundColor.set(next.shade);
    fill.intensity = next.fill;
    lit.set(next.lit);
  };
  paint(inks);

  type Piece = Tile & { born: number; kind: number; slot: number; start: number | null; way: 1 | -1; until: number; /** A que distância está a peça em que ela encosta. Vazio se é a mesa. */ room: number | null; /** A altura agora: a ponte cresce debaixo da peça. */ lift: number; /** O comprimento do degrau. */ long: number; /** A inclinação agora, e a que tinha ao começar a levantar. */ lean: number; from: number; rise: number | null };
  let pieces: Piece[] = [];
  /** As peças da última queda, de trás para a frente. */
  let order: number[] = [];
  let clock = 0;
  let [width, height] = [1, 1];
  let level = 0;
  /** Metade da mesa que se vê, no meio da altura útil. */
  let view = { wide: 10, deep: 5 };
  let covered = -1;
  let quiet = 0;
  const ray = new T.Raycaster();
  const ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const touch = (x: number, y: number): Spot | null => {
    ray.setFromCamera(new T.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
    const at = ray.ray.intersectPlane(ground, new T.Vector3());
    return at && { x: at.x, z: at.z };
  };
  const arrange = () => {
    covered = Math.min(0.62, foot());
    camera.aspect = width / height;
    // Em pé, a câmera se afasta: o caminho precisa de espaço, e a peça, de tamanho para o dedo.
    const far = Math.max(17, Math.min(25, 16 / Math.sqrt(camera.aspect)));
    camera.position.set(0, far * 0.83, far * 0.56);
    camera.lookAt(0, 0, 0);
    // O que os botões cobrem não conta: o centro da mesa sobe.
    camera.setViewOffset(width, height, 0, (covered * height) / 2 - 22, width, height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const top = touch(width / 2, 74);
    const left = touch(0, ((1 - covered) * height) / 2 + 30);
    const low = touch(width / 2, height * (1 - covered));
    view = { wide: Math.abs(left?.x ?? 8), deep: Math.min(Math.abs(top?.z ?? 6), Math.abs(low?.z ?? 6)) };
    const reach = Math.max(view.wide, view.deep) * 1.25 + 2;
    sun.position.set(-reach * 0.62, reach * 1.05, -reach * 0.55);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 3.4 });
    sun.shadow.camera.updateProjectionMatrix();
  };
  const unsize = onSize(host, (wide, high) => {
    [width, height] = [wide, high];
    renderer.setPixelRatio(Math.min(2, devicePixelRatio) * [1, 0.75, 0.55][level]);
    renderer.setSize(wide, high, false);
    arrange();
  });

  const place = new T.Object3D();
  place.rotation.order = "YXZ";
  const colour = new T.Color();
  const move = (seconds: number) => {
    const now = beat();
    const used = sets.map(() => 0);
    let busy = false;
    let planks = 0;
    for (const piece of pieces) {
      const goal = piece.high ?? 0;
      if (piece.lift !== goal) {
        piece.lift = still || Math.abs(goal - piece.lift) < 0.004 ? goal : piece.lift + (goal - piece.lift) * (1 - Math.exp(-seconds * 11));
        busy = true;
      }
      if (piece.lift < 0.02) continue;
      place.position.set(piece.x, piece.lift, piece.z);
      place.rotation.set(0, -piece.turn, 0);
      place.scale.set(piece.long, piece.open && piece.lift > PLANK ? PLANK : piece.lift, STEP_WIDE);
      place.updateMatrix();
      wood.setMatrixAt(planks++, place.matrix);
    }
    wood.count = planks;
    wood.instanceMatrix.needsUpdate = true;
    // Da última a cair para a primeira: cada uma deita só até encostar na seguinte, e nenhuma atravessa a outra.
    for (const at of order) {
      const piece = pieces[at];
      if (!piece || piece.start === null || piece.rise !== null) continue;
      const time = now === null ? 99 : (now - piece.start) * STEP;
      const next = piece.room === null ? null : pieces[at + piece.way];
      const up = next ? next.lift - piece.lift : 0;
      const contact = next ? leanOn(piece.room!, 0, up) : 0.5;
      const free = still ? (time > 0 ? Math.PI / 2 : 0) : leanAt(time, piece.until, Math.max(0.06, contact), up < 0 ? 0.5 : 0);
      // Duas quedas que se encontram ficam escoradas, uma na outra.
      piece.lean = Math.min(free, !next ? Math.PI / 2 : next.way === piece.way || next.start === null ? leanOn(piece.room!, next.lean, up) : Math.asin(Math.min(1, piece.room! / 2 / SIZE.tall)));
    }
    for (const piece of pieces) {
      const age = (clock - piece.born) / GROW;
      let glow = 0;
      if (piece.start !== null && piece.rise === null) {
        const time = now === null ? 99 : (now - piece.start) * STEP;
        glow = time > 0 ? Math.exp(-time * 1.5) : 0;
        busy ||= time < 3;
      } else if (piece.rise !== null) {
        const up = Math.min(1, Math.max(0, (clock - piece.rise) / RISE));
        piece.lean = piece.from * (1 - up) ** 2;
        if (up >= 1) Object.assign(piece, { start: null, rise: null, lean: 0 });
        busy = true;
      }
      const lean = piece.lean;
      const size = age >= 1 || still ? 1 : 1 + 2.4 * (age - 1) ** 3 + 1.4 * (age - 1) ** 2;
      busy ||= age < 1;
      // A peça gira na beirada de baixo, do lado para onde cai.
      const heading = -piece.turn;
      const edge = (SIZE.thick / 2) * piece.way;
      place.position.set(piece.x + Math.cos(piece.turn) * edge, piece.lift, piece.z + Math.sin(piece.turn) * edge);
      place.rotation.set(0, heading, -lean * piece.way);
      place.scale.setScalar(Math.max(0.001, size));
      place.updateMatrix();
      place.matrix.multiply(shift.makeTranslation(-edge, 0, 0));
      const set = sets[piece.kind];
      const slot = used[piece.kind]++;
      set.setMatrixAt(slot, place.matrix);
      set.setColorAt(slot, colour.copy(white).lerp(lit, glow));
    }
    sets.forEach((set, kind) => {
      set.count = used[kind];
      set.instanceMatrix.needsUpdate = true;
      if (set.instanceColor) set.instanceColor.needsUpdate = true;
    });
    return busy;
  };
  const shift = new T.Matrix4();

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = Math.min(2, next);
      sun.shadow.mapSize.setScalar(bare() ? 512 : level > 1 ? 1024 : 2048);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      renderer.setPixelRatio(Math.min(2, devicePixelRatio) * [1, 0.75, 0.55][level]);
      renderer.setSize(width, height, false);
      quiet = 0;
    },
    step(seconds) {
      clock += seconds;
      if (Math.abs(Math.min(0.62, foot()) - covered) > 0.01 && !pieces.some(({ chain }) => chain > 0)) {
        arrange();
        quiet = 0;
      }
      // Mesa parada não precisa ser desenhada de novo.
      quiet = move(seconds) ? 0 : quiet + 1;
      if (quiet < 3) renderer.render(scene, camera);
    },
  });

  return {
    touch,
    get view() {
      return view;
    },
    paint(next: Inks) {
      paint(next);
      quiet = 0;
    },
    /** A mesa passa a ter estas peças. As que já estavam continuam como estão. */
    lay(tiles: readonly Tile[], /** As novas nascem uma a uma, e não juntas. */ parade = false) {
      const had = pieces.length;
      pieces = tiles.map((tile, at) => (at < had && !parade ? Object.assign(pieces[at], tile) : { ...tile, born: clock + (parade ? at * 0.014 : 0), kind: (tile.degree + tile.chain) % KINDS, slot: at, start: null, way: 1, until: STEP, room: null, lift: 0, long: 0.36, lean: 0, from: 0, rise: null }));
      pieces.forEach((piece, at) => {
        const [back, ahead] = [pieces[at - 1], pieces[at + 1]].map((near) => (near?.chain === piece.chain ? Math.hypot(near.x - piece.x, near.z - piece.z) : 0.34));
        piece.long = (back + ahead) / 2 + 0.015;
      });
      quiet = 0;
    },
    /** A queda já está marcada: daqui em diante, `beat` conta o tempo. */
    fall(falls: readonly Fall[]) {
      for (const { tile, at, way } of falls) {
        const piece = pieces[tile];
        const next = tiles(tile + way, piece.chain);
        const gap = next ? (way > 0 ? next.gap : piece.gap) : 2;
        Object.assign(piece, { start: at, way, rise: null, until: gap * STEP, room: next && roomOf(piece, next) });
      }
      order = falls.map(({ tile }) => tile).reverse();
      quiet = 0;
    },
    /** Todas de pé outra vez, em onda. */
    raise() {
      pieces.forEach((piece, at) => {
        if (piece.start !== null) Object.assign(piece, { from: piece.lean, rise: clock + (still ? 0 : (pieces.length - at) * 0.006) });
      });
      quiet = 0;
    },
    /** A peça mais perto de um ponto da mesa, ao alcance de um dedo. */
    near({ x, z }: Spot) {
      let best = { tile: -1, away: 1.3 };
      pieces.forEach((piece, at) => {
        // Uma peça em pé aparece um pouco atrás de onde toca a mesa.
        const away = Math.hypot(piece.x - x, piece.z - 0.35 - piece.lift * 0.67 - z);
        if (away < best.away) best = { tile: at, away };
      });
      return best.tile;
    },
    stop() {
      loop.stop();
      unsize();
      shape.dispose();
      faces.forEach((face) => (face.map?.dispose(), face.dispose()));
      sets.forEach((set) => set.dispose());
      plain.dispose();
      timber.dispose();
      block.dispose();
      wood.dispose();
      floor.geometry.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
  function tiles(at: number, chain: number) {
    return pieces[at]?.chain === chain ? pieces[at] : null;
  }
}
export type Table = ReturnType<typeof mountTable>;
