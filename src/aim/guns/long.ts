import * as T from "three";
import { createKit, type Detail, type Point } from "./kit";

/** Carregador curvo, de cima para baixo. */
const magazine = (x: number, y: number, width: number, drop: number, lean: number): Point[] => [
  [x, y], [x + width, y], [x + width + lean * 0.4, y - drop * 0.5], [x + width + lean, y - drop], [x + lean, y - drop - 0.5], [x + lean * 0.4, y - drop * 0.5],
];
const GRIP: Point[] = [[-9.2, -1.2], [-4.6, -1.2], [-5.0, -3.2], [-6.6, -8.6], [-10.2, -8.2], [-9.4, -5.0]];
const GUARD: Point[] = [[-5.2, -1.4], [1.0, -1.4], [1.0, -3.6], [0.2, -4.4], [-4.2, -4.4], [-5.6, -3.8]];
const GUARD_HOLE: Point[] = [[-4.6, -1.8], [0.4, -1.8], [0.4, -3.3], [-0.1, -3.8], [-4.0, -3.8], [-5.0, -3.3]];
const TRIGGER: Point[] = [[-2.6, -1.5], [-1.9, -1.5], [-2.1, -2.5], [-1.8, -3.2], [-2.3, -3.3], [-2.7, -2.5]];

export function buildSmg(detail?: Detail) {
  const { body, skin, frame, trim, steel, black, glow, extrude, box, tube, finish } = createKit([-1.5, 3.5], 0.35, detail);
  extrude([[-12, -1.2], [11.5, -1.2], [13.2, -0.4], [13.2, 2.2], [12.2, 3.2], [-11, 3.2], [-12.6, 2.2]], 3, skin, 0.3);
  extrude([[-8, -2.0], [8.6, -2.0], [9.4, -1.0], [-9.4, -1.0]], 2.5, frame, 0.2);
  // Guarda-mão ventilado e cano com supressor curto.
  extrude([[12.6, -1.0], [20, -0.6], [20, 2.4], [12.6, 2.8]], 2.6, frame, 0.3);
  for (let i = 0; i < 4; i++) for (const z of [-1.3, 1.3]) box(0.9, 1.1, 0.1, 14.3 + i * 1.5, 0.95, z, black);
  tube(0.62, 2, 19.8, 1.0, steel);
  tube(1.05, 4.6, 21.4, 1.0, trim);
  extrude(magazine(3.2, -1.8, 3.4, 9.4, 1.6), 1.9, trim, 0.2);
  extrude(GRIP, 2.3, frame, 0.5);
  extrude(GUARD, 0.9, frame, 0.12, GUARD_HOLE);
  extrude(TRIGGER, 0.5, steel, 0.06);
  // Coronha dobrável.
  for (const y of [2.3, -0.2]) tube(0.32, 9.4, -21.6, y, steel);
  extrude([[-23, 3.2], [-21.2, 3.2], [-21.2, -3.4], [-22.4, -3.6], [-23, -2.4]], 2.2, black, 0.3);
  // Trilho e ponto vermelho.
  box(14, 0.4, 1.6, 0, 3.5, 0, black);
  extrude([[-1.4, 3.7], [2.6, 3.7], [2.6, 4.4], [-1.4, 4.4]], 1.9, frame, 0.1);
  extrude([[1.4, 4.2], [2.2, 4.2], [2.2, 7.0], [1.4, 7.0]], 2.4, black, 0.08);
  box(0.06, 1.9, 1.7, 1.24, 5.6, 0, glow);
  const bolt = new T.Group();
  body.add(bolt);
  box(2.6, 0.7, 0.5, 5.4, 2.2, 1.6, steel, bolt);
  for (const z of [-1.52, 1.52]) box(7, 0.18, 0.06, -6, -0.65, z, glow);
  return finish([26, 1.0], {
    slide: bolt,
    travel: 1.6,
    hold: { x: 0.15, y: -0.175, z: -0.46, scale: 0.0125 },
    show: { x: 0.17, y: 0.04, z: -0.44, scale: 0.0088 },
  });
}

export function buildRifle(detail?: Detail) {
  const { body, skin, frame, trim, steel, black, glow, extrude, box, tube, finish } = createKit([-1.68, 3.35], 0.19, detail);
  extrude([[-12, -1.4], [9.6, -1.4], [10.4, 0], [10.4, 3.0], [-11, 3.0], [-12.4, 1.8]], 2.9, skin, 0.28);
  extrude([[10.2, -0.9], [27, -0.5], [27.8, 0.4], [27.8, 2.4], [27, 3.0], [10.2, 3.0]], 2.7, skin, 0.35);
  for (let i = 0; i < 6; i++) for (const z of [-1.36, 1.36]) box(1.5, 0.7, 0.1, 13 + i * 2.4, 1.1, z, black);
  tube(0.55, 8, 27, 1.1, steel);
  tube(0.95, 3.2, 34.6, 1.1, trim);
  for (let i = 0; i < 3; i++) box(0.3, 0.4, 2.0, 35.4 + i * 0.8, 1.7, 0, steel);
  extrude(magazine(2.4, -1.6, 4.2, 8.8, 3.0), 1.8, trim, 0.2);
  extrude(GRIP, 2.2, frame, 0.5);
  extrude(GUARD, 0.9, frame, 0.12, GUARD_HOLE);
  extrude(TRIGGER, 0.5, steel, 0.06);
  // Coronha.
  tube(1.0, 7, -18.8, 1.4, black);
  extrude([[-29, 3.0], [-17.6, 2.8], [-17.6, 0.2], [-22, -0.6], [-25.6, -4.0], [-29.6, -4.2]], 2.3, frame, 0.4);
  // Trilho, massa de mira e luneta curta.
  box(37, 0.4, 1.5, 8.6, 3.2, 0, black);
  extrude([[24.4, 3.3], [26, 3.3], [25.6, 6], [24.8, 6]], 0.5, black, 0.06);
  box(0.3, 0.5, 0.2, 25.2, 5.9, 0, glow);
  tube(1.25, 7.4, -5.4, 5.6, black);
  tube(1.05, 0.1, 2.0, 5.6, glow);
  for (const x of [-3.6, 0.2]) box(0.9, 1.6, 1.4, x, 4.0, 0, frame);
  const bolt = new T.Group();
  body.add(bolt);
  box(3.4, 1.1, 0.2, 3.4, 1.8, 1.5, steel, bolt);
  for (const z of [-1.48, 1.48]) box(5, 0.18, 0.06, -7, -0.85, z, glow);
  return finish([37.8, 1.1], {
    slide: bolt,
    travel: 2.2,
    hold: { x: 0.15, y: -0.18, z: -0.46, scale: 0.0118 },
    show: { x: 0.2, y: 0.035, z: -0.46, scale: 0.0078 },
  });
}

export function buildSniper(detail?: Detail) {
  const { body, skin, frame, trim, steel, black, glow, extrude, box, tube, finish } = createKit([-2.2, 2.3], 0.62, detail);
  extrude([[-14, -1.8], [13, -1.8], [21, -0.6], [21.4, 1.2], [20, 1.9], [-13, 1.9], [-14.6, 0.8]], 3, skin, 0.4);
  tube(0.95, 24, 2, 2.3, steel, body, 1.25);
  tube(0.72, 18, 26, 2.3, steel);
  tube(1.2, 4.2, 43.6, 2.3, trim);
  for (let i = 0; i < 3; i++) box(0.5, 1.2, 2.6, 44.6 + i * 1.1, 2.3, 0, black);
  extrude(magazine(2.8, -1.8, 4.6, 3.6, 0.4), 1.9, trim, 0.2);
  extrude(GRIP, 2.3, frame, 0.5);
  extrude(GUARD, 0.9, frame, 0.12, GUARD_HOLE);
  extrude(TRIGGER, 0.5, steel, 0.06);
  // Coronha com apoio de rosto.
  extrude([[-34, 2.2], [-13.6, 1.6], [-13.6, -1.6], [-19, -2.2], [-25, -4.6], [-34, -5.4]], 2.6, skin, 0.5, [[-24, 0], [-17, -0.2], [-19.4, -1.2], [-24, -2.6]]);
  extrude([[-28, 2.2], [-17, 1.9], [-17.4, 3.2], [-27.4, 3.5]], 2.0, black, 0.3);
  box(1, 7.4, 2.7, -34.6, -1.6, 0, black);
  // Luneta.
  tube(1.1, 16, -9, 6.4, black);
  tube(2.0, 5.4, 6.4, 6.4, black, body, 1.2);
  tube(1.75, 4.2, -12.2, 6.4, black, body, 1.75);
  tube(1.7, 0.1, 11.8, 6.4, glow);
  box(1.6, 1.4, 1.6, -0.6, 7.6, 0, frame);
  for (const x of [-5, 4]) box(1.4, 3.2, 1.5, x, 4.2, 0, frame);
  const bolt = new T.Group();
  body.add(bolt);
  tube(0.6, 7, -11, 2.4, steel, bolt);
  const handle = box(0.6, 0.6, 3, -8, 1.8, 2.2, steel, bolt);
  handle.rotation.x = 0.4;
  const knob = new T.Mesh(new T.SphereGeometry(0.75, 16, 12), black);
  knob.position.set(-8, 1.2, 3.7);
  bolt.add(knob);
  return finish([47.8, 2.3], {
    slide: bolt,
    travel: 5,
    hold: { x: 0.14, y: -0.19, z: -0.46, scale: 0.0112 },
    show: { x: 0.2, y: 0.03, z: -0.46, scale: 0.0066 },
  });
}
