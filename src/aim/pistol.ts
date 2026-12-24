import * as T from "three";
import type { SkinId } from "./progress";
import { paint, SKINS } from "./skins";

type Point = [number, number];

/** Pistola própria: perfis 2D extrudados. +x é a frente; depois o grupo gira para -z. */
export function buildPistol() {
  const g = new T.Group();
  const skin = new T.MeshPhysicalMaterial({ clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const frame = new T.MeshStandardMaterial({ roughness: 0.62, metalness: 0.25 });
  const steel = new T.MeshStandardMaterial({ color: 0x8d949f, metalness: 0.95, roughness: 0.28 });
  const black = new T.MeshStandardMaterial({ color: 0x08090b, roughness: 0.8 });
  const glow = new T.MeshBasicMaterial();
  const extrude = (pts: Point[], width: number, mat: T.Material, bevel = 0.12, hole?: Point[]) => {
    const s = new T.Shape(pts.map((p) => new T.Vector2(...p)));
    if (hole) s.holes.push(new T.Path(hole.map((p) => new T.Vector2(...p))));
    const d = width - bevel * 2;
    const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 }), mat);
    m.position.z = -d / 2; return m;
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: T.Material, parent: T.Object3D) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; };

  const slide = new T.Group(); g.add(slide);
  slide.add(extrude([[-9, 0], [9.2, 0], [9.6, 0.5], [9.6, 1.7], [9.1, 2.35], [-8.5, 2.35], [-9.2, 1.7], [-9.2, 0.3]], 2.5, skin, 0.22));
  for (let i = 0; i < 6; i++) for (const z of [-1.24, 1.24]) { const m = box(0.22, 1.7, 0.1, -7.9 + i * 0.52, 1.15, z, black, slide); m.rotation.z = -0.22; }
  for (let i = 0; i < 4; i++) for (const z of [-1.24, 1.24]) { const m = box(0.2, 1.3, 0.1, 6.4 + i * 0.5, 1.15, z, black, slide); m.rotation.z = -0.22; }
  box(3.4, 0.9, 1.4, 0.7, 2.0, 0.62, black, slide); box(3.1, 0.75, 1.3, 0.7, 2.03, 0.6, steel, slide);
  // miras
  box(0.75, 0.75, 0.5, 8.5, 2.85, 0, black, slide); box(0.05, 0.3, 0.26, 8.1, 2.95, 0, glow, slide);
  for (const z of [-0.72, 0.72]) { box(0.9, 0.75, 0.66, -8.0, 2.85, z, black, slide); box(0.05, 0.26, 0.26, -8.47, 2.95, z, glow, slide); }
  // cano
  const barrel = new T.Mesh(new T.CylinderGeometry(0.66, 0.66, 1.4, 28), steel); barrel.rotation.z = Math.PI / 2; barrel.position.set(9.5, 1.25, 0); g.add(barrel);
  const bore = new T.Mesh(new T.CircleGeometry(0.42, 24), black); bore.rotation.y = Math.PI / 2; bore.position.set(10.22, 1.25, 0); g.add(bore);
  // armação, trilho, guarda-mato, gatilho
  g.add(extrude([[-8.7, -0.25], [8.3, -0.25], [8.3, -1.5], [7.8, -1.9], [1.8, -1.9], [-2.2, -1.9], [-7.4, -2.1], [-9.3, -0.9]], 2.3, frame, 0.2));
  for (let i = 0; i < 3; i++) box(0.4, 0.42, 2.0, 4.4 + i * 1.15, -2.05, 0, black, g);
  g.add(extrude([[-2.6, -1.7], [3.0, -1.7], [3.1, -3.6], [2.4, -4.6], [-1.6, -4.7], [-3.0, -4.1]], 0.9, frame, 0.14, [[-1.9, -2.0], [2.4, -2.0], [2.4, -3.5], [1.9, -4.0], [-1.4, -4.1], [-2.2, -3.6]]));
  g.add(extrude([[0.0, -1.9], [0.7, -1.9], [0.45, -2.8], [0.75, -3.6], [0.3, -3.7], [-0.1, -2.8]], 0.55, steel, 0.08));
  // empunhadura
  g.add(extrude([[-7.6, -1.7], [-2.7, -1.7], [-3.1, -3.4], [-3.7, -4.6], [-5.3, -9.0], [-9.4, -8.6], [-8.9, -6.6], [-8.0, -4.4], [-8.2, -3.0]], 2.4, frame, 0.5));
  for (const z of [-1.21, 1.21]) for (let i = 0; i < 9; i++) { const m = box(2.5, 0.12, 0.06, -5.75 - i * 0.18, -3.8 - i * 0.48, z, black, g); m.rotation.z = 0.12; }
  g.add(extrude([[-9.6, -8.8], [-5.1, -9.2], [-5.2, -9.8], [-9.6, -9.5]], 2.5, black, 0.18));
  const line = (z: number) => box(3.4, 0.14, 0.04, 4.6, -0.95, z, glow, g); line(1.16); line(-1.16);

  const flash = new T.Mesh(new T.SphereGeometry(0.9, 12, 8), new T.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.9 }));
  flash.position.set(11.2, 1.25, 0); flash.scale.set(1.7, 0.8, 0.8); flash.visible = false; g.add(flash);

  const root = new T.Group(); g.rotation.y = Math.PI / 2; root.add(g); root.scale.setScalar(0.0135);
  const maps: Partial<Record<SkinId, T.Texture>> = {};
  return {
    root, slide, flash,
    setSkin(id: SkinId) {
      const s = SKINS[id];
      skin.color.set(s.slide.color ?? 0xffffff); skin.metalness = s.slide.metalness; skin.roughness = s.slide.roughness;
      if (s.map && !maps[id]) {
        const texture = paint(1024, 256, s.map);
        texture.repeat.set(1 / 19, 1 / 2.6);
        texture.offset.set(0.5, 0);
        maps[id] = texture;
      }
      skin.map = maps[id] ?? null; skin.needsUpdate = true;
      frame.color.set(s.frame); glow.color.set(s.accent);
    },
  };
}
