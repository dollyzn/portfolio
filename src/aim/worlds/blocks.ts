import * as T from "three";
import { seeded } from "../skins";
import { within } from "./edge";
import { santaHat, snowfall } from "./festive";
import { bark, dirt, grassSide, grassTop, leaves, ore, oreGlow, pixels, planks, stone } from "./pixels";
import type { World, WorldContext } from "./world";

type Cell = [number, number, number];
const CUBE = new T.BoxGeometry(1, 1, 1);

/** Altura do morro em cada coluna: plano onde se joga, sobe nas bordas. */
function hill(x: number, z: number) {
  const edge = Math.max(0, Math.abs(x) - 7) * 0.55 + Math.max(0, -z - 16) * 0.6;
  return edge === 0 ? 0 : Math.max(0, Math.round(edge + Math.sin(x * 0.9) * 0.8 + Math.cos(z * 0.7 + x * 0.3) * 0.9));
}

/** Pontos quadrados de luz: estrelas e vaga-lumes. */
function lamps(count: number, color: number, size: number, spot: (random: () => number) => Cell) {
  const random = seeded(count);
  const spots = new Float32Array(Array.from({ length: count }, () => spot(random)).flat());
  const geometry = new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(spots, 3));
  return new T.Points(geometry, new T.PointsMaterial({ color, size, transparent: true, fog: false, toneMapped: false }));
}

/** Um mundo de cubos, com um vizinho que não gosta de visita. */
export function buildBlocks({ sound, emit, burst, shake, season, night }: WorldContext): World {
  const group = new T.Group();
  const flat = (map: T.Texture) => new T.MeshLambertMaterial({ map });
  const place = (cells: Cell[], material: T.Material | T.Material[]) => {
    const mesh = new T.InstancedMesh(CUBE.clone(), material, cells.length);
    const at = new T.Matrix4();
    cells.forEach(([x, y, z], index) => mesh.setMatrixAt(index, at.makeTranslation(x, y, z)));
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };

  const side = flat(grassSide());
  const soil = flat(dirt());
  const grass: Cell[] = [];
  const rock: Cell[] = [];
  for (let x = -15; x <= 15; x++) for (let z = 2; z >= -26; z--) {
    const top = hill(x, z);
    grass.push([x, top - 0.5, z]);
    for (let y = Math.min(hill(x, z + 1), hill(x - Math.sign(x), z)); y < top; y++) rock.push([x, y - 0.5, z]);
  }
  place(grass, [side, side, flat(grassTop()), soil, side, side]);
  place(rock, flat(stone()));

  const trunks: Cell[] = [];
  const crown: Cell[] = [];
  for (const [x, z, tall] of [[-6, -14, 4], [6, -15, 5], [-9, -9, 4], [9, -10, 4], [1, -19, 5]]) {
    const ground = hill(x, z);
    for (let y = 0; y < tall; y++) trunks.push([x, ground + y + 0.5, z]);
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 0; dy < 4; dy++) {
      const reach = dy < 2 ? 2 : 1;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach || (Math.abs(dx) === reach && Math.abs(dz) === reach && (dy !== 0 || (x + dx) % 2))) continue;
      if (dx || dz || dy > 1) crown.push([x + dx, ground + tall - 1.5 + dy, z + dz]);
    }
  }
  place(trunks, flat(bark()));
  place(crown, flat(leaves()));

  const sun = new T.Mesh(new T.PlaneGeometry(night ? 4.2 : 6, night ? 4.2 : 6), new T.MeshBasicMaterial({ color: night ? 0xe6ecff : 0xfff0b0, fog: false, toneMapped: false }));
  sun.position.set(-15, 20, -42);
  sun.lookAt(0, 1.6, 0);
  const clouds = new T.Group();
  const white = new T.MeshBasicMaterial({ color: night ? 0x3a4668 : 0xffffff, transparent: true, opacity: night ? 0.6 : 0.85, fog: false, toneMapped: false });
  for (const [x, y, z, w, d] of [[-22, 15, -34, 10, 4], [-4, 17, -40, 12, 5], [14, 14.5, -32, 9, 4], [26, 17, -38, 11, 5]]) {
    const cloud = new T.Mesh(CUBE.clone(), white);
    cloud.position.set(x, y, z);
    cloud.scale.set(w, 1, d);
    clouds.add(cloud);
  }
  group.add(sun, clouds, night ? new T.HemisphereLight(0x7f97e6, 0x1c2036, 0.42) : new T.HemisphereLight(0xcfe8ff, 0x5d5a3c, 0.8));
  const light = new T.DirectionalLight(night ? 0x9db4ff : 0xffe9c4, night ? 0.5 : 2.6);
  light.position.set(-10, 15, 4);
  light.target.position.set(0, 0, -9);
  // A sombra é calculada uma vez só: aqui quase nada sai do lugar.
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.03;
  Object.assign(light.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, far: 50 });
  light.shadow.autoUpdate = false;
  light.shadow.needsUpdate = true;
  group.add(light, light.target);

  const flies = night ? lamps(46, 0xc8ff6a, 0.11, (random) => [(random() - 0.5) * 18, 0.5 + random() * 2.4, -5 - random() * 13]) : null;
  if (flies) group.add(flies, lamps(240, 0xffffff, 0.34, (random) => [(random() - 0.5) * 110, 12 + random() * 38, -48 - random() * 8]));
  const snow = season === "natal" ? snowfall() : null;
  if (snow) group.add(snow.points);

  const target = new T.Mesh(
    new T.BoxGeometry(1.7, 1.7, 1.7),
    new T.MeshStandardMaterial({ map: ore(), emissiveMap: oreGlow(), emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.7 }),
  );

  // O vizinho: vem andando, chia e explode. Acertar antes rende um diamante.
  const hide = new T.MeshLambertMaterial({ map: pixels(41, (_x, _y, r) => ["#6fa24d", "#5c8d3d", "#83b862", "#4d7a33", "#93c274"][Math.floor(r() * 5)]), emissive: 0xffffff, emissiveIntensity: 0 });
  const face = hide.clone();
  // Testa franzida, olhos juntos e um dente só: mal-humorado de nascença.
  const FACE = ["", "", "", "", "..xxx......xxx..", "....xxx..xxx....", "...xxx....xxx...", "...xox....xox...", "...xxx....xxx...", "", "......xxxx......", "....xxxxxxxx....", "....xx.oo.xx....", "....x......x....", "", ""];
  face.map = pixels(43, (x, y, r) => ({ x: "#16210f", o: "#e9f5d8" })[FACE[y][x] ?? ""] ?? ["#6fa24d", "#5c8d3d", "#83b862"][Math.floor(r() * 3)]);
  const neighbor = new T.Group();
  const part = (w: number, h: number, d: number, x: number, y: number, z: number, material: T.Material | T.Material[] = hide) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    neighbor.add(mesh);
    return mesh;
  };
  part(0.62, 0.62, 0.62, 0, 1.5, 0, [hide, hide, hide, hide, face, hide]);
  part(0.5, 0.85, 0.3, 0, 0.78, 0);
  const feet = [[-0.15, 0.24], [0.15, 0.24], [-0.15, -0.24], [0.15, -0.24]].map(([x, z]) => part(0.26, 0.4, 0.28, x, 0.2, z));
  if (season === "natal") {
    const hat = santaHat();
    hat.scale.setScalar(0.62);
    hat.position.y = 1.8;
    neighbor.add(hat);
  }
  neighbor.visible = false;
  group.add(neighbor);

  const WALK = 5.5;
  /** De onde ele vem e até onde chega, para os lados. */
  const path = { far: 6.2, near: 2.6 };
  const FUSE = 1.5;
  let played = 0;
  let arrives = 4;
  let from = -1;
  let gone = false;
  let hissed = false;
  const reset = () => {
    played = 0;
    arrives = 3 + Math.random() * 4;
    from = Math.random() < 0.5 ? -1 : 1;
    gone = hissed = neighbor.visible = false;
  };
  const middle = () => neighbor.position.clone().add(new T.Vector3(0, 1, 0));

  return {
    group,
    sky: night ? 0x0e1530 : 0x8fc8f5,
    fog: night ? [18, 48] : [24, 52],
    exposure: night ? 0.8 : 0.9,
    reflections: night ? 0.16 : 0.4,
    target,
    shard: 0xff6a5c,
    door: flat(planks()),
    props: [
      {
        object: neighbor,
        hit() {
          gone = true;
          neighbor.visible = false;
          sound.crumble();
          burst(middle(), 0x5ff0e6);
          emit("criatura");
        },
      },
    ],
    reset,
    fit(edge) {
      path.near = within(2.6, -6.8, 0.45, edge);
      // Entra pela borda da tela, e não de longe dela.
      path.far = Math.min(6.2, 13.5 * edge + 0.4);
    },
    update(seconds, delta, playing) {
      clouds.position.x = ((seconds * 0.35 + 30) % 60) - 30;
      if (flies) {
        flies.position.set(Math.sin(seconds * 0.5) * 0.5, Math.sin(seconds * 0.8) * 0.2, Math.cos(seconds * 0.4) * 0.5);
        flies.material.opacity = 0.65 + Math.sin(seconds * 2.2) * 0.35;
      }
      snow?.update(seconds, delta);
      target.rotation.set(seconds * 0.5, seconds * 0.8, 0);
      if (!playing || gone) return;
      played += delta;
      const walked = played - arrives;
      if (walked < 0) return;
      neighbor.visible = true;
      const step = Math.min(1, walked / WALK);
      neighbor.position.set(from * T.MathUtils.lerp(path.far, path.near, step), 0, T.MathUtils.lerp(-13.5, -6.8, step));
      neighbor.lookAt(0, 0, 0);
      feet.forEach((foot, index) => (foot.rotation.x = step < 1 ? Math.sin(walked * 9 + (index % 3 ? Math.PI : 0)) * 0.5 : 0));
      if (step < 1) return;
      if (!hissed) {
        hissed = true;
        sound.hiss();
      }
      const fuse = (walked - WALK) / FUSE;
      const flash = Math.floor(fuse * 8) % 2 ? 0.55 : 0;
      hide.emissiveIntensity = face.emissiveIntensity = flash;
      neighbor.scale.setScalar(1 + fuse * 0.18);
      if (fuse < 1) return;
      gone = true;
      neighbor.visible = false;
      neighbor.scale.setScalar(1);
      hide.emissiveIntensity = face.emissiveIntensity = 0;
      burst(middle(), 0xe8e8e8);
      sound.boom();
      shake();
      emit("explosao");
    },
  };
}
