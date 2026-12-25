import * as T from "three";
import { within } from "./edge";
import { santaHat } from "./festive";

/** Área onde elas ciscam: atrás do balcão, longe da altura dos alvos. */
const YARD = { x: 5.4, near: -9.2, far: -13 };
const spotIn = (wide: number) => new T.Vector3(T.MathUtils.randFloatSpread(wide * 2), 0, T.MathUtils.randFloat(YARD.far, YARD.near));

/** Uma galinha: anda, para, cisca. Corre quando ouve tiro. */
export function createChicken(festive: boolean) {
  let wide = YARD.x;
  const spot = () => spotIn(wide);
  const root = new T.Group();
  const white = new T.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.95 });
  const red = new T.MeshStandardMaterial({ color: 0xc92f2f, roughness: 0.8 });
  const yellow = new T.MeshStandardMaterial({ color: 0xe8a52c, roughness: 0.7 });
  const add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, parent: T.Object3D = root) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  add(new T.SphereGeometry(0.22, 16, 12), white, 0, 0.36, 0).scale.set(0.85, 0.9, 1.15);
  add(new T.ConeGeometry(0.13, 0.3, 8), white, 0, 0.5, -0.27).rotation.x = -0.8;
  for (const side of [-1, 1]) add(new T.SphereGeometry(0.15, 12, 8), white, side * 0.17, 0.38, -0.02).scale.set(0.35, 0.7, 1.1);
  const legs = [-0.08, 0.08].map((x) => {
    const hip = new T.Group();
    hip.position.set(x, 0.2, 0);
    root.add(hip);
    add(new T.CylinderGeometry(0.016, 0.016, 0.2, 6), yellow, 0, -0.1, 0, hip);
    add(new T.BoxGeometry(0.07, 0.015, 0.11), yellow, 0, -0.19, 0.03, hip);
    return hip;
  });
  // O pescoço gira daqui, para ela bicar o chão.
  const neck = new T.Group();
  neck.position.set(0, 0.46, 0.17);
  root.add(neck);
  add(new T.CylinderGeometry(0.065, 0.1, 0.26, 10), white, 0, 0.09, 0.02, neck);
  add(new T.SphereGeometry(0.09, 12, 10), white, 0, 0.23, 0.04, neck);
  add(new T.ConeGeometry(0.032, 0.09, 8), yellow, 0, 0.22, 0.15, neck).rotation.x = Math.PI / 2;
  add(new T.SphereGeometry(0.03, 8, 6), red, 0, 0.15, 0.12, neck);
  for (const z of [0, 0.045, 0.09]) add(new T.SphereGeometry(0.03, 8, 6), red, 0, 0.32 - Math.abs(z - 0.045) * 0.3, z, neck);
  const eye = new T.MeshBasicMaterial({ color: 0x0b0c0e });
  for (const side of [-1, 1]) add(new T.SphereGeometry(0.014, 6, 6), eye, side * 0.075, 0.25, 0.08, neck);
  if (festive) {
    const hat = santaHat();
    hat.scale.setScalar(0.17);
    hat.position.set(0, 0.29, 0.03);
    neck.add(hat);
  }

  root.scale.setScalar(1.25);
  root.position.copy(spot());
  let goal = spot();
  let rest = Math.random() * 3;
  let fear = 0;
  /** Uma explosão por perto manda a galinha para o alto. */
  let air: T.Vector3 | null = null;
  let clock = Math.random() * 9;
  return {
    root,
    /** O cercado encolhe com a tela: ela volta para dentro na hora. */
    fit(edge: number) {
      wide = Math.abs(within(YARD.x, YARD.near, 0.4, edge));
      root.position.x = T.MathUtils.clamp(root.position.x, -wide, wide);
      goal = spot();
    },
    scare() {
      fear = 1.6;
      rest = 0;
      goal = spot();
    },
    fly(from: T.Vector3) {
      const way = root.position.clone().sub(from).setY(0).normalize();
      air = way.multiplyScalar(3 + Math.random() * 2).setY(6.5 + Math.random() * 2.5);
    },
    back() {
      air = null;
      root.rotation.set(0, root.rotation.y, 0);
      root.visible = true;
      root.position.copy(spot());
      fear = 0;
    },
    update(delta: number) {
      if (!root.visible) return;
      clock += delta;
      fear = Math.max(0, fear - delta);
      if (air) {
        air.y -= 15 * delta;
        root.position.addScaledVector(air, delta);
        root.position.x = T.MathUtils.clamp(root.position.x, -wide - 1.6, wide + 1.6);
        root.position.z = T.MathUtils.clamp(root.position.z, -14.5, -8);
        root.rotation.x += delta * 9;
        for (const leg of legs) leg.rotation.x = Math.sin(clock * 30) * 0.8;
        if (root.position.y > 0) return;
        air = null;
        root.position.y = 0;
        root.rotation.x = 0;
        this.scare();
      }
      if (rest > 0) {
        rest -= delta;
        neck.rotation.x = Math.max(0, Math.sin(clock * 3.2)) ** 3 * 1.7;
        for (const leg of legs) leg.rotation.x = 0;
        return;
      }
      const way = goal.clone().sub(root.position);
      const far = way.length();
      if (far < 0.12) {
        rest = fear ? 0 : 1 + Math.random() * 3.5;
        goal = spot();
        return;
      }
      const speed = fear ? 3.2 : 0.55;
      root.position.addScaledVector(way, Math.min(1, (speed * delta) / far));
      const turn = Math.atan2(way.x, way.z) - root.rotation.y;
      root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, delta * 8);
      const pace = clock * (fear ? 24 : 9);
      legs.forEach((leg, index) => (leg.rotation.x = Math.sin(pace + index * Math.PI) * 0.7));
      neck.rotation.x = Math.sin(pace) * 0.1;
    },
  };
}
