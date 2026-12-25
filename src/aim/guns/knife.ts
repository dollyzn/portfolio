import * as T from "three";
import { createKit, type Detail, type Point } from "./kit";

/** Uma curva que passa pelos pontos, em pedacinhos retos. */
const curve = (points: Point[], pieces: number): Point[] =>
  new T.SplineCurve(points.map((point) => new T.Vector2(...point))).getPoints(pieces).map(({ x, y }) => [x, y]);
const circle = (radius: number): Point[] => Array.from({ length: 40 }, (_, at) => [Math.cos((at / 40) * Math.PI * 2) * radius, Math.sin((at / 40) * Math.PI * 2) * radius]);

/** Uma karambit: lâmina em garra e uma argola no fim do cabo. O zero fica no meio da argola, que é por onde ela gira. */
export function buildKnife(detail?: Detail) {
  const { body: g, skin, frame, trim, steel, black, glow, extrude, box, finish } = createKit([-1.5, 3.4], 0.42, detail);

  extrude(circle(2), 1.1, trim, 0.2, circle(1.25));
  // cabo, com o lugar de cada dedo
  const back = curve([[1.7, 1], [4, 1.9], [7, 2.45], [10, 2.6]], 16);
  const fingers = curve([[10, -1], [9.2, -1.1], [8.1, -0.45], [7, -0.75], [5.9, -0.15], [4.9, -0.6], [3.9, -0.2], [2.9, -0.95], [1.7, -1]], 36);
  extrude([...back, ...fingers], 1.9, frame, 0.42);
  // lâmina e fio
  const spine = curve([[9.8, 2.5], [12.4, 3], [15.4, 2.3], [17.9, 0.2], [19.2, -2.8], [19.3, -5.4]], 30);
  const edge = curve([[19.3, -5.4], [18.1, -3], [16.4, -1.3], [14, -0.5], [11.6, -0.6], [9.8, -0.9]], 30);
  extrude([...spine, ...edge.slice(1)], 0.8, skin, 0.3);
  const cut = curve([[19.25, -5.9], [17.7, -3.5], [16.1, -1.95], [13.9, -1.15], [11.8, -1.2], [10.6, -1.4]], 30);
  extrude([...edge.slice(0, -3), ...cut.reverse()], 0.24, steel, 0.06);
  // onde o polegar apoia
  for (let i = 0; i < 5; i++) { const m = box(0.2, 0.36, 0.86, 11 + i * 0.5, 3.12 + i * 0.03, 0, black, g); m.rotation.z = 0.12 - i * 0.05; }
  // guarda, rebites e o filete aceso
  const guard = extrude([[9.5, -1.7], [10.5, -1.6], [10.6, 3], [9.7, 3.1]], 2.2, trim, 0.2);
  guard.renderOrder = 1;
  for (const [x, y] of [[3.6, 0.65], [8.3, 1]] as const) {
    const rivet = new T.Mesh(new T.CylinderGeometry(0.38, 0.38, 2.04, 20), steel);
    rivet.rotation.x = Math.PI / 2;
    rivet.position.set(x, y, 0);
    g.add(rivet);
  }
  for (const z of [-0.96, 0.96]) { const m = box(2.6, 0.16, 0.05, 5.95, 0.98, z, glow, g); m.rotation.z = 0.09; }

  const slide = new T.Group();
  g.add(slide);
  return finish(null, {
    slide,
    travel: 0,
    hold: { x: 0.21, y: -0.2, z: -0.44, scale: 0.0098 },
    show: { x: 0.17, y: 0.035, z: -0.42, scale: 0.0125 },
    center: [9.2, -0.4],
    rest: { pitch: 0.1, yaw: 1.05, tilt: 0.95 },
  });
}
