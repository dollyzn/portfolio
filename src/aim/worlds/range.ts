import * as T from "three";
import { HEAD } from "../drills";
import { paint, seeded } from "../skins";
import { fairyLights } from "./festive";
import { orb, type World, type WorldContext } from "./world";

/** Pista aberta, de dia, com robôs de treino. Só a cabeça conta. */
export function buildRange({ season }: WorldContext): World {
  const group = new T.Group();
  const add = (geometry: T.BufferGeometry, material: T.Material | T.Material[], x: number, y: number, z: number, parent: T.Object3D = group) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const plain = (color: number, roughness = 0.85) => new T.MeshStandardMaterial({ color, roughness, envMapIntensity: 0.5 });
  const lit = (color: number) => new T.MeshBasicMaterial({ color, toneMapped: false });

  const sky = paint(64, 512, (g, w, h) => {
    const day = g.createLinearGradient(0, 0, 0, h);
    day.addColorStop(0, "#3f86b8");
    day.addColorStop(0.6, "#9fcbdc");
    day.addColorStop(1, "#f1e4cf");
    g.fillStyle = day;
    g.fillRect(0, 0, w, h);
  });
  add(new T.SphereGeometry(80, 32, 16), new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false, toneMapped: false }), 0, 0, 0);

  const slabs = paint(512, 512, (g, w, h) => {
    const random = seeded(12);
    g.fillStyle = "#b9b4a8";
    g.fillRect(0, 0, w, h);
    for (let at = 0; at < 2400; at++) {
      g.fillStyle = `rgba(${random() > 0.5 ? "255,250,235" : "60,54,44"},${random() * 0.1})`;
      g.fillRect(random() * w, random() * h, 1 + random() * 4, 1 + random() * 4);
    }
    g.strokeStyle = "rgba(70,64,54,.5)";
    g.lineWidth = 5;
    g.strokeRect(0, 0, w, h);
  });
  slabs.repeat.set(16, 16);
  add(new T.PlaneGeometry(56, 56), new T.MeshStandardMaterial({ map: slabs, roughness: 0.95 }), 0, 0, -14).rotation.x = -Math.PI / 2;

  // Muros baixos com faixa, e a parede do fundo que segura as balas.
  const wall = plain(0xe7e0d0);
  const teal = plain(0x1f7f86, 0.6);
  const coral = plain(0xe8674c, 0.6);
  add(new T.BoxGeometry(30, 4.2, 0.6), wall, 0, 2.1, -16);
  add(new T.BoxGeometry(30, 0.5, 0.62), teal, 0, 3.4, -15.98);
  for (const side of [-1, 1]) {
    add(new T.BoxGeometry(0.6, 3, 22), wall, side * 9.4, 1.5, -8);
    add(new T.BoxGeometry(0.62, 0.35, 22), coral, side * 9.38, 2.5, -8);
    // Torres com janela, para o fundo não ficar vazio.
    for (const [x, z, tall] of [[14, -24, 11], [20, -30, 15], [8, -34, 9]]) {
      add(new T.BoxGeometry(4.6, tall, 4.6), wall, side * x, tall / 2, z);
      add(new T.BoxGeometry(5, 0.4, 5), side > 0 ? coral : teal, side * x, tall + 0.2, z);
      for (let level = 2; level < tall - 1; level += 2.4) add(new T.BoxGeometry(1.7, 0.9, 0.1), plain(0x3b5560, 0.25), side * x, level, z + 2.31);
    }
  }
  // Trilhos: os robôs andam por cima deles.
  for (const z of [-9, -10.8, -12.5]) {
    add(new T.BoxGeometry(17.6, 0.05, 0.5), plain(0x565f66, 0.5), 0, 0.03, z);
    add(new T.BoxGeometry(17.6, 0.02, 0.05), lit(0x35d0c8), 0, 0.065, z);
  }
  // Metros no chão, como em todo estande.
  for (const far of [5, 10]) {
    const map = paint(256, 128, (g, w, h) => {
      g.fillStyle = "#e8674c";
      g.font = "700 104px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(`${far} m`, w / 2, h / 2 + 6);
    });
    for (const side of [-1, 1]) add(new T.PlaneGeometry(1.5, 0.75), new T.MeshBasicMaterial({ map, transparent: true }), side * 6.9, 0.04, -far).rotation.x = -Math.PI / 2;
  }
  const counter = plain(0x2d3a42, 0.6);
  add(new T.BoxGeometry(20, 0.95, 0.4), counter, 0, 0.475, -2.6);
  add(new T.BoxGeometry(20, 0.06, 0.55), teal, 0, 0.97, -2.6);
  // Nuvens que passam devagar.
  const clouds = Array.from({ length: 7 }, (_, at) => {
    const cloud = new T.Group();
    const random = seeded(at * 31 + 4);
    for (let ball = 0; ball < 5; ball++) add(new T.SphereGeometry(1.6 + random() * 1.8, 12, 8), new T.MeshBasicMaterial({ color: 0xfdf6ea, fog: false }), (ball - 2) * 2.1, random() * 1.1, 0, cloud).scale.y = 0.5;
    cloud.position.set(-54 + at * 18, 21 + random() * 9, -60);
    group.add(cloud);
    return cloud;
  });

  // O robô: a cabeça é o alvo, e o corpo vai pendurado nela, na medida dela.
  const target = orb(0xf0ede4, 0xff7a4d, 0.25);
  const body = new T.Group();
  const unit = HEAD.y / HEAD.r;
  const shell = plain(0xe3ded2, 0.5);
  const joint = plain(0x33424b, 0.6);
  add(new T.BoxGeometry(1.5, 0.42, 0.7), lit(0xff7a4d), 0, 0.08, 0.72, target);
  add(new T.CylinderGeometry(0.38, 0.38, 0.6, 12), joint, 0, -1.15, 0, body);
  add(new T.BoxGeometry(2.7, 2.5, 1.4), shell, 0, -2.6, 0, body);
  add(new T.BoxGeometry(1.1, 0.5, 0.1), teal, 0, -2.2, 0.72, body);
  for (const side of [-1, 1]) {
    add(new T.CapsuleGeometry(0.34, 1.7, 4, 10), joint, side * 1.75, -2.8, 0, body);
    add(new T.CapsuleGeometry(0.42, unit - 5.3, 4, 10), joint, side * 0.62, -(unit + 3.7) / 2, 0, body);
  }
  add(new T.CylinderGeometry(1.5, 1.7, 0.3, 24), coral, 0, -unit + 0.15, 0, body);
  target.add(body);

  const lights = season ? fairyLights(Array.from({ length: 60 }, (_, at) => new T.Vector3(-9 + (at / 59) * 18, 4.1 - Math.sin((((at / 59) * 4) % 1) * Math.PI) * 0.45, -15.5)), 0.07) : null;
  if (lights) group.add(lights.group);

  group.add(new T.HemisphereLight(0xdff1ff, 0xa58d6a, 1.5));
  const sun = new T.DirectionalLight(0xfff0d2, 2.1);
  sun.position.set(-7, 12, 6);
  group.add(sun);

  return {
    group,
    sky: 0xcfdcd9,
    fog: [30, 90],
    exposure: 0.95,
    reflections: 0.6,
    target,
    body,
    shard: 0xff9d6b,
    door: new T.MeshStandardMaterial({ color: 0x1f7f86, roughness: 0.6 }),
    props: [],
    update(seconds, delta) {
      for (const cloud of clouds) if ((cloud.position.x += delta * 0.5) > 62) cloud.position.x = -62;
      lights?.update(seconds);
    },
  };
}
