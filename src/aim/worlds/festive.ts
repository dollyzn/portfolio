import * as T from "three";
import { paint, seeded } from "../skins";

const matte = (color: number, glow = 0) => new T.MeshStandardMaterial({ color, roughness: 0.85, emissive: color, emissiveIntensity: glow });
const put = <Item extends T.Object3D>(item: Item, x: number, y: number, z: number, parent?: T.Object3D) => {
  item.position.set(x, y, z);
  parent?.add(item);
  return item;
};
const LIGHTS = [0xff4d4d, 0xffd24a, 0x4dff88, 0x58b4ff, 0xff7ad9];

/** Gorro de Papai Noel, com a ponta caída. Um de largura: quem usa dá o tamanho. */
export function santaHat() {
  const hat = new T.Group();
  const red = matte(0xd3202f, 0.12);
  const white = matte(0xf6f8fb, 0.15);
  const rim = put(new T.Mesh(new T.TorusGeometry(0.48, 0.14, 8, 20), white), 0, 0.08, 0, hat);
  rim.rotation.x = Math.PI / 2;
  put(new T.Mesh(new T.ConeGeometry(0.47, 0.75, 18), red), 0, 0.45, 0, hat);
  const tip = put(new T.Mesh(new T.ConeGeometry(0.2, 0.55, 12), red), 0.2, 0.78, 0, hat);
  tip.rotation.z = -1.9;
  put(new T.Mesh(new T.SphereGeometry(0.15, 12, 10), white), 0.48, 0.7, 0, hat);
  return hat;
}

/** Luzinhas que piscam em grupos, para pendurar em qualquer ponto. */
export function fairyLights(points: T.Vector3[], size = 0.05) {
  const group = new T.Group();
  const strings = LIGHTS.map((color, index) => {
    const mine = points.filter((_, at) => at % LIGHTS.length === index);
    const material = new T.MeshBasicMaterial({ color, toneMapped: false });
    const mesh = new T.InstancedMesh(new T.SphereGeometry(size, 8, 6), material, mine.length);
    const at = new T.Matrix4();
    mine.forEach((point, spot) => mesh.setMatrixAt(spot, at.makeTranslation(point.x, point.y, point.z)));
    mesh.computeBoundingSphere();
    group.add(mesh);
    return { material, full: new T.Color(color) };
  });
  return {
    group,
    update(seconds: number) {
      strings.forEach(({ material, full }, index) => material.color.copy(full).multiplyScalar(0.72 + 0.28 * Math.sin(seconds * 2.4 + index * 1.9)));
    },
  };
}

export function christmasTree() {
  const tree = new T.Group();
  const leaf = new T.MeshStandardMaterial({ color: 0x1f6b3c, roughness: 0.9, flatShading: true });
  put(new T.Mesh(new T.CylinderGeometry(0.14, 0.18, 0.5, 10), matte(0x5b3a1e)), 0, 0.25, 0, tree);
  const points: T.Vector3[] = [];
  [[1.15, 1.2, 0.95], [0.9, 1.1, 1.65], [0.62, 1, 2.3]].forEach(([radius, height, y], floor) => {
    put(new T.Mesh(new T.ConeGeometry(radius, height, 11), leaf), 0, y, 0, tree);
    for (let at = 0; at < 14; at++) {
      const angle = at * 1.7 + floor;
      const low = (at % 4) / 5;
      const reach = radius * (1 - low) + 0.02;
      points.push(new T.Vector3(Math.cos(angle) * reach, y - height / 2 + low * height + 0.04, Math.sin(angle) * reach));
    }
  });
  const lights = fairyLights(points);
  const star = put(new T.Mesh(new T.OctahedronGeometry(0.2), new T.MeshBasicMaterial({ color: 0xffe27a, toneMapped: false })), 0, 2.95, 0, tree);
  tree.add(lights.group);
  return {
    group: tree,
    update(seconds: number) {
      lights.update(seconds);
      star.rotation.y = seconds;
    },
  };
}

/** Caixa com fita. Serve de presente e de caixa de fogos. */
export function giftBox(paper: number, ribbon: number, size = 0.62) {
  const box = new T.Group();
  const wrap = matte(paper, 0.08);
  const band = matte(ribbon, 0.2);
  put(new T.Mesh(new T.BoxGeometry(size, size, size), wrap), 0, size / 2, 0, box);
  put(new T.Mesh(new T.BoxGeometry(size * 1.08, size * 0.16, size * 1.08), wrap), 0, size * 0.96, 0, box);
  put(new T.Mesh(new T.BoxGeometry(size * 0.18, size * 1.07, size * 1.1), band), 0, size * 0.52, 0, box);
  put(new T.Mesh(new T.BoxGeometry(size * 1.1, size * 1.07, size * 0.18), band), 0, size * 0.52, 0, box);
  for (const side of [-1, 1]) {
    const loop = put(new T.Mesh(new T.TorusGeometry(size * 0.17, size * 0.05, 8, 16), band), side * size * 0.17, size * 1.18, 0, box);
    loop.rotation.z = side * 0.5;
  }
  return box;
}

const dot = () =>
  paint(64, 64, (g, w, h) => {
    const glow = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    glow.addColorStop(0, "#fff");
    glow.addColorStop(0.35, "rgba(255,255,255,.75)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
  });

/** Neve numa caixa em volta de quem joga: o floco que passa do chão volta para o alto. */
export function snowfall(count = 700, area = { x: 26, y: 14, z: 28 }) {
  const random = seeded(2512);
  const spots = new Float32Array(count * 3);
  for (let at = 0; at < count; at++) spots.set([(random() - 0.5) * area.x, random() * area.y, -random() * area.z - 1], at * 3);
  const geometry = new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(spots, 3));
  const points = new T.Points(geometry, new T.PointsMaterial({ map: dot(), size: 0.13, transparent: true, depthWrite: false, opacity: 0.9, fog: false }));
  points.frustumCulled = false;
  return {
    points,
    update(seconds: number, delta: number) {
      for (let at = 0; at < count; at++) {
        const y = spots[at * 3 + 1] - delta * (0.7 + (at % 7) * 0.12);
        spots[at * 3 + 1] = y < 0 ? area.y : y;
        spots[at * 3] += Math.sin(seconds * 0.8 + at) * delta * 0.25;
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

const SPARKS = 110;
/** Segundos subindo e segundos aberto. */
const RISE = 1.05;
const BLOOM = 1.8;
/** Fogos: um foguete com cauda sobe do chão, freia e abre numa esfera de faíscas. Reaproveita os mesmos pontos. */
export function fireworks(slots = 4) {
  const group = new T.Group();
  const map = dot();
  const shells = Array.from({ length: slots }, () => {
    const spots = new Float32Array(SPARKS * 3);
    const geometry = new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(spots, 3));
    const material = new T.PointsMaterial({ map, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false });
    const points = new T.Points(geometry, material);
    points.frustumCulled = false;
    points.visible = false;
    group.add(points);
    const ways = Array.from({ length: SPARKS }, () => new T.Vector3().randomDirection().multiplyScalar(0.75 + Math.random() * 0.25));
    return { spots, geometry, material, points, ways, from: new T.Vector3(), top: 0, age: 0, spread: 1 };
  });
  let next = 0;
  return {
    group,
    launch(from: T.Vector3, top: number, spread: number, color = LIGHTS[next % LIGHTS.length]) {
      const shell = shells[next++ % slots];
      shell.from.copy(from);
      shell.top = top;
      shell.spread = spread;
      shell.age = 0;
      shell.material.color.set(color);
      shell.points.visible = true;
    },
    update(delta: number) {
      for (const shell of shells) {
        if (!shell.points.visible) continue;
        shell.age += delta;
        const open = Math.max(0, shell.age - RISE) / BLOOM;
        const height = (age: number) => T.MathUtils.lerp(shell.from.y, shell.top, 1 - (1 - T.MathUtils.clamp(age / RISE, 0, 1)) ** 2);
        if (!open) {
          // Cada ponto é o foguete um instante atrás, cada vez mais solto: vira a cauda.
          shell.ways.forEach((way, at) => {
            const late = at / SPARKS;
            const loose = late * shell.spread * 0.07;
            shell.spots.set([shell.from.x + way.x * loose, height(shell.age - late * 0.42), shell.from.z + way.z * loose], at * 3);
          });
          shell.material.size = shell.spread * 0.09;
        } else {
          const reach = shell.spread * (1 - (1 - Math.min(1, open)) ** 3);
          shell.ways.forEach((way, at) => {
            shell.spots.set([shell.from.x + way.x * reach, shell.top + way.y * reach - open * open * shell.spread * 0.45, shell.from.z + way.z * reach], at * 3);
          });
          shell.material.size = shell.spread * 0.14;
        }
        shell.geometry.attributes.position.needsUpdate = true;
        shell.material.opacity = 1 - open ** 2;
        if (open >= 1) shell.points.visible = false;
      }
    },
  };
}
