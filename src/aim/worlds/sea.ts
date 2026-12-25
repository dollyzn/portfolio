import * as T from "three";
import { paint, seeded } from "../skins";
import { orb, type World, type WorldContext } from "./world";

const WATER = 0x07405c;
const SEGMENTS = 18;

/** O fundo do mar. Lá atrás, onde a água escurece, tem alguém. */
export function buildSea({ sound, emit, burst }: WorldContext): World {
  const group = new T.Group();
  const random = seeded(4546);
  const range = (low: number, high: number) => low + (high - low) * random();

  const sand = new T.PlaneGeometry(70, 50, 90, 64);
  const points = sand.attributes.position;
  for (let index = 0; index < points.count; index++) {
    const x = points.getX(index);
    const y = points.getY(index);
    const far = Math.max(0, Math.hypot(x * 0.8, y + 4) - 9);
    points.setZ(index, Math.sin(x * 0.7 + y * 0.35) * 0.12 + Math.sin(y * 1.3) * 0.07 + far * 0.12 * (1 + Math.sin(x * 0.4) * 0.6));
  }
  sand.computeVertexNormals();
  const grain = paint(256, 256, (g, w, h) => {
    g.fillStyle = "#8f8a68";
    g.fillRect(0, 0, w, h);
    for (let index = 0; index < 5000; index++) {
      g.fillStyle = `rgba(${random() > 0.5 ? "214,214,180" : "60,62,48"},${random() * 0.3})`;
      g.fillRect(random() * w, random() * h, 2, 2);
    }
  });
  grain.repeat.set(24, 18);
  const floor = new T.Mesh(sand, new T.MeshStandardMaterial({ map: grain, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -14);
  group.add(floor);

  const rock = new T.MeshStandardMaterial({ color: 0x31454c, roughness: 0.95, flatShading: true });
  const boulder = (x: number, z: number, size: number, tall = 1) => {
    const geometry = new T.IcosahedronGeometry(size, 1);
    const vertices = geometry.attributes.position;
    // O mesmo ponto aparece em várias faces: o ruído sai da posição, para a pedra não abrir.
    for (let index = 0; index < vertices.count; index++) {
      const [a, b, c] = [vertices.getX(index), vertices.getY(index), vertices.getZ(index)];
      const bump = 1 + Math.sin(a * 5.1 + b * 3.7 + c * 4.3 + x) * 0.16;
      vertices.setXYZ(index, a * bump, b * bump * tall, c * bump);
    }
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, rock);
    mesh.position.set(x, size * 0.3 * tall, z);
    group.add(mesh);
  };
  for (const [x, z, size, tall] of [[-7.5, -12, 1.9, 1.5], [-9.5, -8, 1.5, 1], [8, -13, 2.2, 1.7], [9.6, -7.5, 1.3, 1], [-3, -18, 1.7, 1], [4.5, -19, 2.4, 1.2], [-13, -17, 3.4, 1.8], [13.5, -18, 3.2, 2]]) boulder(x, z, size, tall);

  // Corais: galhos e bolas, acesos de leve.
  const coral = [0xff5f7e, 0xffa24a, 0xc05cff, 0x37e0c2].map((color) => new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.28, roughness: 0.7 }));
  for (const [x, z] of [[-5.4, -9.4], [5.8, -9], [-4.6, -14], [6.4, -15.5], [2.4, -16.5], [-8.6, -10], [8.2, -10.4], [-1.6, -15.4]]) {
    const material = coral[Math.floor(random() * coral.length)];
    const count = 4 + Math.floor(random() * 5);
    const branch = random() > 0.4;
    for (let index = 0; index < count; index++) {
      const tall = range(0.35, 0.95);
      const mesh = new T.Mesh(branch ? new T.ConeGeometry(0.09, tall, 7) : new T.SphereGeometry(tall * 0.32, 12, 9), material);
      mesh.position.set(x + range(-0.45, 0.45), branch ? tall / 2 : tall * 0.24, z + range(-0.4, 0.4));
      if (branch) mesh.rotation.set(range(-0.4, 0.4), 0, range(-0.5, 0.5));
      group.add(mesh);
    }
  }

  const weed = new T.MeshStandardMaterial({ color: 0x2f8f56, emissive: 0x0c3b22, roughness: 0.8, side: T.DoubleSide });
  const kelp = Array.from({ length: 34 }, (_, index) => {
    const tall = range(2, 5.4);
    const geometry = new T.PlaneGeometry(0.26, tall, 1, 9);
    const vertices = geometry.attributes.position;
    for (let at = 0; at < vertices.count; at++) vertices.setX(at, vertices.getX(at) + Math.sin(vertices.getY(at) * 2.1 + index) * 0.11);
    geometry.translate(0, tall / 2, 0);
    const mesh = new T.Mesh(geometry, weed);
    const left = index % 2 ? -1 : 1;
    mesh.position.set(left * range(5.6, 11), 0, range(-19, -7));
    mesh.rotation.y = random() * 3;
    group.add(mesh);
    return mesh;
  });

  // Luz que desce da superfície.
  const beam = new T.MeshBasicMaterial({
    map: paint(64, 256, (g, w, h) => {
      const down = g.createLinearGradient(0, 0, 0, h);
      down.addColorStop(0, "rgba(255,255,255,.9)");
      down.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = down;
      g.fillRect(0, 0, w, h);
      const across = g.createLinearGradient(0, 0, w, 0);
      across.addColorStop(0, "rgba(0,0,0,1)");
      across.addColorStop(0.5, "rgba(0,0,0,0)");
      across.addColorStop(1, "rgba(0,0,0,1)");
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = across;
      g.fillRect(0, 0, w, h);
    }),
    color: 0x7fe3ff, transparent: true, opacity: 0.2, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false,
  });
  const beams = Array.from({ length: 7 }, (_, index) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(range(1.6, 3.4), 15), beam);
    mesh.position.set(-11 + index * 3.7, 6.4, range(-19, -11));
    mesh.rotation.z = 0.24;
    group.add(mesh);
    return mesh;
  });

  const spots = new Float32Array(170 * 3);
  for (let index = 0; index < spots.length; index += 3) spots.set([range(-11, 11), range(0, 7), range(-19, -2)], index);
  const bubbles = new T.Points(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(spots, 3)), new T.PointsMaterial({ color: 0xc9f6ff, size: 0.055, transparent: true, opacity: 0.6, depthWrite: false }));
  group.add(bubbles);

  const fishShape = new T.ConeGeometry(0.09, 0.36, 5).rotateX(-Math.PI / 2).scale(0.55, 1, 1);
  const schools = [{ x: -3.5, y: 4.2, z: -15, color: 0xffd257, turn: 1 }, { x: 5, y: 3, z: -17, color: 0x7fdcff, turn: -1 }].map(({ x, y, z, color, turn }) => {
    const mesh = new T.InstancedMesh(fishShape.clone(), new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.18, roughness: 0.4 }), 22);
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, x, y, z, turn, fish: Array.from({ length: 22 }, () => ({ angle: range(0, 0.9), radius: range(2.2, 3.6), lift: range(-0.7, 0.7) })) };
  });

  // O leviatã: uma fila de vértebras que segue a cabeça.
  const skin = new T.MeshStandardMaterial({ color: 0x062433, emissive: 0x031a26, roughness: 0.6 });
  const lure = new T.MeshBasicMaterial({ color: 0x5ff2ff, fog: false });
  const eye = new T.MeshBasicMaterial({ color: 0xff5f7e, fog: false });
  const leviathan = new T.Group();
  const spine = Array.from({ length: SEGMENTS }, (_, index) => {
    const size = index === 0 ? 1.25 : Math.max(0.16, 1.1 * Math.sin(((index + 2.6) / (SEGMENTS + 2.6)) * Math.PI) ** 0.8);
    const bone = new T.Group();
    const flesh = new T.Mesh(new T.SphereGeometry(size, 18, 14), skin);
    flesh.scale.set(1.35, 0.9, 0.8);
    bone.add(flesh);
    if (index === 0) {
      for (const y of [0.22, -0.62]) {
        const jaw = new T.Mesh(new T.ConeGeometry(0.62, 2.3, 12), skin);
        jaw.rotation.z = -Math.PI / 2 + (y > 0 ? 0.12 : -0.2);
        jaw.position.set(1.7, y, 0);
        bone.add(jaw);
      }
      for (const [x, y] of [[0.95, 0.5], [0.45, 0.62], [1.35, 0.36]]) {
        const spot = new T.Mesh(new T.SphereGeometry(0.13, 10, 8), eye);
        spot.position.set(x, y, 0.86);
        bone.add(spot);
      }
    } else {
      const spot = new T.Mesh(new T.SphereGeometry(0.07 + size * 0.06, 10, 8), lure);
      spot.position.set(0, -size * 0.1, size * 0.82);
      const fin = new T.Mesh(new T.ConeGeometry(size * 0.42, size * 1.7, 4), skin);
      fin.position.set(-0.2, size * 1.1, 0);
      fin.rotation.z = 0.7;
      bone.add(spot, fin);
    }
    leviathan.add(bone);
    return bone;
  });
  leviathan.visible = false;
  group.add(leviathan);

  group.add(new T.HemisphereLight(0x7fd4f2, 0x0d3440, 1.15));
  const sun = new T.DirectionalLight(0xa9ecff, 0.95);
  sun.position.set(-4, 12, 2);
  group.add(sun);

  let played = 0;
  let arrives = 5;
  let way = 1;
  let warned = false;
  let scared = 0;
  const at = new T.Object3D();
  const swim = (time: number, speed: number) => {
    spine.forEach((bone, index) => {
      const along = -27 + time * speed - index * 1.12;
      const wave = time * 1.7 - index * 0.42;
      bone.position.set(way * along, 4.6 + Math.sin(wave) * 0.75, -23 + Math.cos(wave * 0.7) * 0.8);
      bone.rotation.set(0, way > 0 ? 0 : Math.PI, Math.cos(wave) * 0.22);
      // Virado para o outro lado, os olhos continuam do lado de quem joga.
      bone.scale.z = way;
    });
    return -27 + time * speed - SEGMENTS * 1.12 > 27;
  };

  return {
    group,
    sky: WATER,
    fog: [5, 36],
    exposure: 0.95,
    reflections: 0.5,
    target: orb(0xff8a2a, 0xff5a12, 1.2),
    shard: 0xffb36b,
    door: rock.clone(),
    props: [
      {
        object: leviathan,
        hit() {
          if (scared) return;
          scared = played;
          sound.growl();
          burst(spine[4].position, 0x5ff2ff);
          emit("leviata");
        },
      },
    ],
    reset() {
      played = scared = 0;
      arrives = 3 + Math.random() * 4;
      way = Math.random() < 0.5 ? -1 : 1;
      warned = leviathan.visible = false;
    },
    update(seconds, delta, playing) {
      kelp.forEach((mesh, index) => (mesh.rotation.z = Math.sin(seconds * 0.8 + index) * 0.09));
      beams.forEach((mesh, index) => (mesh.position.x = -11 + index * 3.7 + Math.sin(seconds * 0.18 + index * 2) * 1.1));
      for (let index = 1; index < spots.length; index += 3) spots[index] = spots[index] > 7 ? 0 : spots[index] + delta * (0.35 + (index % 7) * 0.05);
      bubbles.geometry.attributes.position.needsUpdate = true;
      for (const { mesh, x, y, z, turn, fish } of schools) {
        fish.forEach(({ angle, radius, lift }, index) => {
          const now = (seconds * 0.45 + angle) * turn;
          at.position.set(x + Math.cos(now) * radius * 1.7, y + lift + Math.sin(seconds * 2 + index) * 0.07, z + Math.sin(now) * radius);
          at.rotation.y = -now + (turn > 0 ? Math.PI : 0);
          at.updateMatrix();
          mesh.setMatrixAt(index, at.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (!playing) return;
      played += delta;
      if (played < arrives) return;
      if (!warned) {
        warned = leviathan.visible = true;
        sound.growl();
        emit("leviata-perto");
      }
      // Levou um tiro: termina a travessia com pressa.
      const time = played - arrives + (scared ? (played - scared) * 2.2 : 0);
      if (leviathan.visible && swim(time, 4.4)) leviathan.visible = false;
    },
  };
}
