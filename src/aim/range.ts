import * as T from "three";
import { paint, seeded, type Draw } from "./skins";

type Triple = [number, number, number];

/** Sala de treino. Os alvos nascem entre o balcão e a parede do fundo. */
export function buildRange(scene: T.Scene) {
  const concrete = (base: string, amp: number, seed: number): Draw => (g, w, h) => {
    const r = seeded(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * amp})`; const s = 1 + r() * 5; g.fillRect(r() * w, r() * h, s, s); }
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 5; g.strokeRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2; g.strokeRect(5, 5, w - 10, h - 10);
  };
  const mat = (tex: T.Texture, rx: number, ry: number, o: T.MeshStandardMaterialParameters) => { tex.repeat.set(rx, ry); return new T.MeshStandardMaterial({ map: tex, ...o }); };
  const plane = (w: number, h: number, m: T.Material, p: Triple, r: Triple) => { const x = new T.Mesh(new T.PlaneGeometry(w, h), m); x.position.set(...p); x.rotation.set(...r); scene.add(x); };
  const wall = concrete('#2b2e35', 0.04, 3), floor = concrete('#25282e', 0.045, 11);
  plane(16, 26, mat(paint(512, 512, floor), 8, 13, { roughness: 0.6, metalness: 0.05 }), [0, 0, -9], [-Math.PI / 2, 0, 0]);
  plane(16, 26, new T.MeshStandardMaterial({ color: 0x15181e, roughness: 1 }), [0, 5.2, -9], [Math.PI / 2, 0, 0]);
  plane(16, 5.2, mat(paint(512, 512, wall), 8, 2.6, { roughness: 0.85 }), [0, 2.6, -16], [0, 0, 0]);
  plane(26, 5.2, mat(paint(512, 512, wall), 13, 2.6, { roughness: 0.85 }), [-8, 2.6, -9], [0, Math.PI / 2, 0]);
  plane(26, 5.2, mat(paint(512, 512, wall), 13, 2.6, { roughness: 0.85 }), [8, 2.6, -9], [0, -Math.PI / 2, 0]);
  const strip = new T.MeshBasicMaterial({ color: 0xe6efff }), blue = new T.MeshBasicMaterial({ color: 0x3f8cff });
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number, m: T.Material) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); scene.add(b); };
  const dark = new T.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.6, metalness: 0.4 });
  for (const x of [-4, 4]) bar(0.16, 0.05, 20, x, 5.12, -8, strip);
  for (const x of [-7.96, 7.96]) bar(0.05, 0.05, 25, x, 0.32, -9, blue);
  bar(15.9, 0.05, 0.05, 0, 0.32, -15.95, blue);
  for (let i = 0; i < 5; i++) for (const x of [-7.75, 7.75]) bar(0.5, 5.2, 0.5, x, 2.6, -1 - i * 3.7, dark);
  for (let i = 0; i < 6; i++) bar(16, 0.22, 0.3, 0, 5.0, -0.5 - i * 3, dark);
  bar(16, 0.95, 0.35, 0, 0.475, -2.6, dark); bar(16, 0.05, 0.5, 0, 0.97, -2.6, new T.MeshStandardMaterial({ color: 0x2b3039, roughness: 0.75, metalness: 0.2 }));
  scene.add(new T.HemisphereLight(0xcfe0ff, 0x1a1d24, 0.75));
  for (const [x, z] of [[-4, -4], [4, -4], [-4, -12], [4, -12]]) { const l = new T.PointLight(0xe8efff, 20, 16, 1.7); l.position.set(x, 4.6, z); scene.add(l); }
  for (const x of [-5.5, 0, 5.5]) { const l = new T.PointLight(0x3f8cff, 3.2, 7, 1.6); l.position.set(x, 0.5, -14.4); scene.add(l); }
}
