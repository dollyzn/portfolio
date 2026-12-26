import * as T from "three";
import { paint } from "../skins";

/** Um telefone de emergência de outra época, preso na parede. Cada toque acende uma luz; na terceira, a linha completa. */
export function createPhone() {
  const root = new T.Group();
  const shell = new T.MeshStandardMaterial({ color: 0xc79a1f, roughness: 0.55, metalness: 0.15 });
  const dark = new T.MeshStandardMaterial({ color: 0x15181c, roughness: 0.7 });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: T.Material) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  };
  box(0.5, 0.74, 0.16, 0, 0, 0, shell);
  // A aba que cobre o fone.
  for (const x of [-0.24, 0.24]) box(0.05, 0.74, 0.34, x, 0, 0.12, shell);
  box(0.53, 0.05, 0.34, 0, 0.37, 0.12, shell);
  box(0.11, 0.46, 0.09, -0.12, -0.06, 0.13, dark);
  for (const y of [0.13, -0.25]) box(0.13, 0.1, 0.13, -0.12, y, 0.14, dark);
  const screen = new T.Mesh(
    new T.PlaneGeometry(0.2, 0.17),
    new T.MeshBasicMaterial({
      map: paint(96, 82, (g, w, h) => {
        g.fillStyle = "#04140b";
        g.fillRect(0, 0, w, h);
        g.fillStyle = "#6dffa8";
        g.font = "700 15px ui-monospace, Menlo, Consolas, monospace";
        for (const [at, line] of ["> LINHA", "  ABERTA", "> _"].entries()) g.fillText(line, 7, 24 + at * 21);
        g.fillStyle = "rgba(0,0,0,.35)";
        for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
      }),
    }),
  );
  screen.position.set(0.1, 0.17, 0.085);
  root.add(screen);
  const lamps = [0, 1, 2].map((at) => {
    const lamp = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.03, 14).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: 0x3a1512 }));
    lamp.position.set(0.035 + at * 0.066, -0.06, 0.09);
    root.add(lamp);
    return lamp;
  });
  let lit = 0;
  return {
    root,
    /** Diz qual luz acendeu, de 1 a 3. Com todas acesas, fica na última. */
    ring() {
      lit = Math.min(3, lit + 1);
      for (const lamp of lamps.slice(0, lit)) lamp.material.color.set(lit === 3 ? 0x5dffa0 : 0xffb52e);
      return lit;
    },
  };
}
