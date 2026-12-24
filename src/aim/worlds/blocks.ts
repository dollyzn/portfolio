import * as T from "three";
import { bark, dirt, grassSide, grassTop, leaves, ore, oreGlow, pixels, planks, stone } from "./pixels";
import type { World, WorldContext } from "./world";

type Cell = [number, number, number];
const CUBE = new T.BoxGeometry(1, 1, 1);

/** Altura do morro em cada coluna: plano onde se joga, sobe nas bordas. */
function hill(x: number, z: number) {
  const edge = Math.max(0, Math.abs(x) - 7) * 0.55 + Math.max(0, -z - 16) * 0.6;
  return edge === 0 ? 0 : Math.max(0, Math.round(edge + Math.sin(x * 0.9) * 0.8 + Math.cos(z * 0.7 + x * 0.3) * 0.9));
}

/** Um mundo de cubos, com um vizinho que não gosta de visita. */
export function buildBlocks({ sound, emit, burst, shake }: WorldContext): World {
  const group = new T.Group();
  const flat = (map: T.Texture) => new T.MeshLambertMaterial({ map });
  const place = (cells: Cell[], material: T.Material | T.Material[]) => {
    const mesh = new T.InstancedMesh(CUBE.clone(), material, cells.length);
    const at = new T.Matrix4();
    cells.forEach(([x, y, z], index) => mesh.setMatrixAt(index, at.makeTranslation(x, y, z)));
    mesh.computeBoundingSphere();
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

  const sun = new T.Mesh(new T.PlaneGeometry(6, 6), new T.MeshBasicMaterial({ color: 0xfff0b0, fog: false, toneMapped: false }));
  sun.position.set(-15, 20, -42);
  sun.lookAt(0, 1.6, 0);
  const clouds = new T.Group();
  const white = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false, toneMapped: false });
  for (const [x, y, z, w, d] of [[-22, 15, -34, 10, 4], [-4, 17, -40, 12, 5], [14, 14.5, -32, 9, 4], [26, 17, -38, 11, 5]]) {
    const cloud = new T.Mesh(CUBE.clone(), white);
    cloud.position.set(x, y, z);
    cloud.scale.set(w, 1, d);
    clouds.add(cloud);
  }
  group.add(sun, clouds, new T.HemisphereLight(0xcfe8ff, 0x5d5a3c, 1.35));
  const light = new T.DirectionalLight(0xffe9c4, 1.7);
  light.position.set(-7, 12, 5);
  group.add(light);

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
  neighbor.visible = false;
  group.add(neighbor);

  const WALK = 5.5;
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
    sky: 0x8fc8f5,
    fog: [24, 52],
    exposure: 0.9,
    reflections: 0.75,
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
    update(seconds, delta, playing) {
      clouds.position.x = ((seconds * 0.35 + 30) % 60) - 30;
      target.rotation.set(seconds * 0.5, seconds * 0.8, 0);
      if (!playing || gone) return;
      played += delta;
      const walked = played - arrives;
      if (walked < 0) return;
      neighbor.visible = true;
      const step = Math.min(1, walked / WALK);
      neighbor.position.set(from * T.MathUtils.lerp(6.2, 2.6, step), 0, T.MathUtils.lerp(-13.5, -6.8, step));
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
