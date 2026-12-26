import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Point = [number, number, number];
const TAIL = 15;

/** Um cone cortado que desce de `y` = 0, para os membros girarem pela ponta de cima. */
const bone = (length: number, from: number, to: number) => new T.CylinderGeometry(from, to, length, 10).translate(0, -length / 2, 0);
const ball = (size: Point, at: Point = [0, 0, 0], tilt = 0) => new T.SphereGeometry(1, 22, 16).scale(...size).rotateX(tilt).translate(...at);
const spike = (size: number, length: number, at: Point, tilt: number, turn = 0) => new T.ConeGeometry(size, length, 7).rotateX(tilt).rotateY(turn).translate(...at);

/** Quem mora na ventilação. Olha para +z, e mede uns dois metros e meio em pé. */
export function createStalker() {
  const hide = new T.MeshStandardMaterial({ color: 0x0c1014, roughness: 0.3, metalness: 0.6, envMapIntensity: 1.5 });
  const shell = new T.MeshStandardMaterial({ color: 0x10161b, roughness: 0.07, metalness: 0.45, envMapIntensity: 2.2 });
  const teeth = new T.MeshStandardMaterial({ color: 0xc9d4d8, roughness: 0.15, metalness: 0.9, envMapIntensity: 1.6 });

  const joint = (parent: T.Object3D, at: Point, skin: T.Material, ...shapes: T.BufferGeometry[]) => {
    const group = new T.Group();
    group.position.set(...at);
    // Um desenho por junta, e não um por osso.
    group.add(new T.Mesh(mergeGeometries(shapes), skin));
    for (const shape of shapes) shape.dispose();
    parent.add(group);
    return group;
  };

  const root = new T.Group();
  const body = new T.Group();
  body.scale.setScalar(1.18);
  root.add(body);
  const hips = joint(body, [0, 1.3, 0], hide, ball([0.15, 0.13, 0.13]), ball([0.09, 0.2, 0.09], [0, 0.16, 0.02]));

  const ribs = Array.from({ length: 7 }, (_, at) => {
    const wide = 0.12 + Math.sin(((at + 1) / 8) * Math.PI) * 0.1;
    return new T.TorusGeometry(wide, 0.017, 6, 20).scale(1, 0.8, 1).rotateX(Math.PI / 2 + 0.3).translate(0, 0.2 + at * 0.075, 0.015);
  });
  const pipes = [-1, 1].flatMap((side) => [
    new T.CylinderGeometry(0.036, 0.024, 0.5, 9).rotateX(-1.05).rotateZ(side * -0.25).translate(side * 0.12, 0.72, -0.24),
    new T.CylinderGeometry(0.03, 0.02, 0.38, 9).rotateX(-1.35).rotateZ(side * -0.2).translate(side * 0.1, 0.5, -0.24),
  ]);
  const vertebrae = Array.from({ length: 8 }, (_, at) => spike(0.028, 0.11, [0, 0.14 + at * 0.08, -0.15], -1.9));
  const chest = joint(hips, [0, 0.12, 0.02], hide, ball([0.15, 0.36, 0.12], [0, 0.4, 0]), ball([0.24, 0.1, 0.11], [0, 0.66, -0.01]), ...ribs, ...pipes, ...vertebrae);

  const neck = joint(chest, [0, 0.72, 0.02], hide, bone(-0.18, 0.05, 0.075), ball([0.065, 0.065, 0.09], [0, 0.17, 0.05]));
  const head = joint(neck, [0, 0.2, 0.05], shell, ball([0.125, 0.135, 0.47], [0, 0.07, -0.18], 0.2), ball([0.1, 0.085, 0.14], [0, 0.005, 0.14]));
  joint(head, [0, 0, 0], hide, ...[-1, 1].flatMap((side) => [ball([0.02, 0.045, 0.34], [side * 0.112, 0.02, -0.14], 0.2), ball([0.018, 0.05, 0.09], [side * 0.075, -0.05, 0.16])]));
  const jaw = joint(head, [0, -0.05, 0.05], hide, ball([0.068, 0.035, 0.14], [0, -0.03, 0.09]));
  const row = (y: number, tilt: number) => Array.from({ length: 9 }, (_, at) => {
    const turn = (at / 8 - 0.5) * 2.1;
    return spike(0.011, 0.052, [Math.sin(turn) * 0.072, y, 0.12 + Math.cos(turn) * 0.13], tilt);
  });
  joint(head, [0, 0, 0], teeth, ...row(-0.062, Math.PI));
  joint(jaw, [0, 0, -0.05], teeth, ...row(0.016, 0));

  const arms = [-1, 1].map((side) => {
    const shoulder = joint(chest, [side * 0.25, 0.64, 0], hide, bone(0.44, 0.045, 0.034), ball([0.06, 0.06, 0.06]));
    const elbow = joint(shoulder, [0, -0.44, 0], hide, bone(0.46, 0.036, 0.024), ball([0.042, 0.042, 0.042]), spike(0.02, 0.2, [0, 0.05, -0.07], -0.7));
    const hand = joint(elbow, [0, -0.46, 0], hide, ball([0.038, 0.05, 0.026], [0, -0.03, 0]), ...[-1.5, -0.5, 0.5, 1.5].map((finger) => new T.ConeGeometry(0.012, 0.25, 6).rotateX(Math.PI).rotateZ(finger * 0.16).translate(finger * 0.024, -0.17, 0.012)));
    return { side, shoulder, elbow, hand };
  });
  const legs = [-1, 1].map((side) => {
    const thigh = joint(hips, [side * 0.12, -0.02, 0], hide, bone(0.56, 0.085, 0.05), ball([0.085, 0.09, 0.085]));
    const shin = joint(thigh, [0, -0.56, 0], hide, bone(0.5, 0.05, 0.03), ball([0.052, 0.055, 0.052]));
    const foot = joint(shin, [0, -0.5, 0], hide, bone(0.3, 0.032, 0.026), ...[-1, 0, 1].map((toe) => new T.ConeGeometry(0.018, 0.2, 6).rotateX(1.75).rotateY(toe * 0.35).translate(toe * 0.03, -0.3, 0.09)));
    return { side, thigh, shin, foot };
  });

  const tail: T.Group[] = [];
  for (let at = 0; at < TAIL; at++) {
    const thick = 0.052 * (1 - at / (TAIL + 2));
    const last = at === TAIL - 1;
    tail.push(
      joint(tail[at - 1] ?? hips, at ? [0, 0, -0.16] : [0, 0.02, -0.08], hide, new T.CylinderGeometry(thick * 0.85, thick, 0.17, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.08), last ? new T.ConeGeometry(0.045, 0.34, 4).scale(0.35, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.3) : spike(thick * 0.5, thick * 2.4, [0, thick * 1.2, -0.08], -0.5)),
    );
  }

  return {
    root,
    /** Onde fica a cabeça, na cena. */
    face: () => head.getWorldPosition(new T.Vector3()),
    /**
     * `step` é o passo, em radianos; `crouch`, o quanto ela se abaixa; `turn`, para que lado olha,
     * em radianos; `rage`, a boca aberta e os braços para a frente. De 0 a 1, menos o passo e o olhar.
     */
    pose(time: number, { step = 0, stride = 0, crouch = 0, turn = 0, rage = 0 }) {
      const breath = Math.sin(time * 1.6) * 0.02;
      hips.position.y = 1.3 - crouch * 0.52 + Math.abs(Math.sin(step)) * 0.035 * stride;
      hips.rotation.z = Math.sin(step) * 0.05 * stride;
      chest.rotation.set(0.42 + crouch * 0.62 + rage * 0.25 + breath, -Math.sin(step) * 0.12 * stride, 0);
      neck.rotation.set(-0.2 - crouch * 0.45 - rage * 0.3, turn * 0.45, 0);
      head.rotation.set(-0.12 - crouch * 0.1, turn * 0.55, turn * 0.12 + Math.sin(time * 0.9) * 0.05);
      jaw.rotation.x = 0.1 + rage * 0.65 + Math.max(0, Math.sin(time * 0.7)) * 0.08;
      for (const { side, shoulder, elbow, hand } of arms) {
        const swing = Math.sin(step + (side > 0 ? Math.PI : 0)) * stride;
        shoulder.rotation.set(-0.35 - crouch * 0.75 - rage * 1.25 + swing * 0.4, 0, side * (0.22 + crouch * 0.18));
        elbow.rotation.x = -0.75 - crouch * 0.35 + rage * 0.45 - Math.max(0, swing) * 0.3;
        hand.rotation.x = 0.35 - rage * 0.7;
      }
      for (const { side, thigh, shin, foot } of legs) {
        const swing = Math.sin(step + (side > 0 ? 0 : Math.PI)) * stride;
        thigh.rotation.set(-0.42 - crouch * 0.75 - swing * 0.5, 0, side * (0.06 + crouch * 0.16));
        shin.rotation.x = 0.95 + crouch * 0.85 + Math.max(0, swing) * 0.45;
        foot.rotation.x = -0.55 - crouch * 0.1;
      }
      tail.forEach((part, at) => {
        part.rotation.x = at < 5 ? 0.09 : -0.13 - crouch * 0.05;
        part.rotation.y = Math.sin(time * 1.5 - at * 0.42) * 0.085;
      });
    },
  };
}
