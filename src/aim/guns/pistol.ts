import * as T from "three";
import { createKit, type Detail } from "./kit";

export function buildPistol(detail?: Detail) {
  const { body: g, skin, frame, trim, steel, black, glow, extrude, box, tube, finish } = createKit([-0.22, 2.57], 0.325, detail);

  const slide = new T.Group(); g.add(slide);
  extrude([[-9, 0], [9.2, 0], [9.6, 0.5], [9.6, 1.7], [9.1, 2.35], [-8.5, 2.35], [-9.2, 1.7], [-9.2, 0.3]], 2.5, skin, 0.22, undefined, slide);
  for (let i = 0; i < 6; i++) for (const z of [-1.24, 1.24]) { const m = box(0.22, 1.7, 0.1, -7.9 + i * 0.52, 1.15, z, black, slide); m.rotation.z = -0.22; }
  for (let i = 0; i < 4; i++) for (const z of [-1.24, 1.24]) { const m = box(0.2, 1.3, 0.1, 6.4 + i * 0.5, 1.15, z, black, slide); m.rotation.z = -0.22; }
  box(3.4, 0.9, 1.4, 0.7, 2.0, 0.62, black, slide); box(3.1, 0.75, 1.3, 0.7, 2.03, 0.6, steel, slide);
  // miras
  box(0.75, 0.75, 0.5, 8.5, 2.85, 0, black, slide); box(0.05, 0.3, 0.26, 8.1, 2.95, 0, glow, slide);
  for (const z of [-0.72, 0.72]) { box(0.9, 0.75, 0.66, -8.0, 2.85, z, black, slide); box(0.05, 0.26, 0.26, -8.47, 2.95, z, glow, slide); }
  // cano
  tube(0.66, 1.4, 8.8, 1.25, steel);
  // armação, trilho, guarda-mato, gatilho
  extrude([[-8.7, -0.25], [8.3, -0.25], [8.3, -1.5], [7.8, -1.9], [1.8, -1.9], [-2.2, -1.9], [-7.4, -2.1], [-9.3, -0.9]], 2.3, frame, 0.2);
  for (let i = 0; i < 3; i++) box(0.4, 0.42, 2.0, 4.4 + i * 1.15, -2.05, 0, black, g);
  extrude([[-2.6, -1.7], [3.0, -1.7], [3.1, -3.6], [2.4, -4.6], [-1.6, -4.7], [-3.0, -4.1]], 0.9, frame, 0.14, [[-1.9, -2.0], [2.4, -2.0], [2.4, -3.5], [1.9, -4.0], [-1.4, -4.1], [-2.2, -3.6]]);
  extrude([[0.0, -1.9], [0.7, -1.9], [0.45, -2.8], [0.75, -3.6], [0.3, -3.7], [-0.1, -2.8]], 0.55, steel, 0.08);
  // empunhadura
  extrude([[-7.6, -1.7], [-2.7, -1.7], [-3.1, -3.4], [-3.7, -4.6], [-5.3, -9.0], [-9.4, -8.6], [-8.9, -6.6], [-8.0, -4.4], [-8.2, -3.0]], 2.4, frame, 0.5);
  for (const z of [-1.21, 1.21]) for (let i = 0; i < 9; i++) { const m = box(2.5, 0.12, 0.06, -5.75 - i * 0.18, -3.8 - i * 0.48, z, black, g); m.rotation.z = 0.12; }
  extrude([[-9.6, -8.8], [-5.1, -9.2], [-5.2, -9.8], [-9.6, -9.5]], 2.5, trim, 0.18);
  const line = (z: number) => box(3.4, 0.14, 0.04, 4.6, -0.95, z, glow, g); line(1.16); line(-1.16);

  const pose = { scale: 0.0135 };
  return finish([10.2, 1.25], {
    slide,
    travel: 1.9,
    hold: { x: 0.17, y: -0.17, z: -0.44, ...pose },
    show: { x: 0.17, y: 0.035, z: -0.42, ...pose },
  });
}
