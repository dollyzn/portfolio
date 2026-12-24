import * as T from "three";
import type { SkinId } from "../progress";
import { paint, SKINS } from "../skins";

export type Point = [number, number];
/** Onde a arma fica na mão e como ela aparece na vitrine do menu. */
export type Pose = { x: number; y: number; z: number; scale: number };
export type Gun = {
  root: T.Group;
  /** Peça que recua a cada tiro, e quanto. */
  slide: T.Object3D;
  travel: number;
  flash: T.Object3D;
  hold: Pose;
  show: Pose;
  setSkin(id: SkinId): void;
};

/**
 * Peças para montar uma arma em código: perfis 2D extrudados, caixas e tubos.
 * +x é a frente, z é a largura; no fim o grupo gira para -z, que é para onde a câmera olha.
 */
export function createKit(length: number, height = 2.6) {
  const body = new T.Group();
  const skin = new T.MeshPhysicalMaterial({ clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const frame = new T.MeshStandardMaterial({ roughness: 0.62, metalness: 0.25 });
  const steel = new T.MeshStandardMaterial({ color: 0x8d949f, metalness: 0.95, roughness: 0.28 });
  const black = new T.MeshStandardMaterial({ color: 0x08090b, roughness: 0.8 });
  const glow = new T.MeshBasicMaterial();

  const extrude = (points: Point[], width: number, material: T.Material, bevel = 0.12, hole?: Point[], parent: T.Object3D = body) => {
    const shape = new T.Shape(points.map((point) => new T.Vector2(...point)));
    if (hole) shape.holes.push(new T.Path(hole.map((point) => new T.Vector2(...point))));
    const depth = width - bevel * 2;
    const mesh = new T.Mesh(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 }), material);
    mesh.position.z = -depth / 2;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: T.Material, parent: T.Object3D = body) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  /** Tubo deitado, de `x` até `x + size`. */
  const tube = (radius: number, size: number, x: number, y: number, material: T.Material, parent: T.Object3D = body, end = radius) => {
    const mesh = new T.Mesh(new T.CylinderGeometry(radius, end, size, 28), material);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(x + size / 2, y, 0);
    parent.add(mesh);
    return mesh;
  };

  function finish(muzzle: Point, parts: { slide: T.Object3D; travel: number; hold: Pose; show: Pose }): Gun {
    const bore = new T.Mesh(new T.CircleGeometry(0.42, 24), black);
    bore.rotation.y = Math.PI / 2;
    bore.position.set(muzzle[0] + 0.02, muzzle[1], 0);
    const flash = new T.Mesh(new T.SphereGeometry(0.9, 12, 8), new T.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.9 }));
    flash.position.set(muzzle[0] + 1, muzzle[1], 0);
    flash.scale.set(1.7, 0.8, 0.8);
    flash.visible = false;
    body.add(bore, flash);
    body.rotation.y = Math.PI / 2;
    const root = new T.Group();
    root.add(body);

    const maps: Partial<Record<SkinId, T.Texture>> = {};
    return {
      root,
      flash,
      ...parts,
      setSkin(id) {
        const look = SKINS[id];
        skin.color.set(look.slide.color ?? 0xffffff);
        skin.metalness = look.slide.metalness;
        skin.roughness = look.slide.roughness;
        if (look.map && !maps[id]) {
          // A pintura tem a proporção da pistola: nas armas longas ela se repete em vez de esticar.
          const [w, h] = look.size ?? [1024, 256];
          const texture = paint(w, h, look.map, look.size !== undefined);
          texture.repeat.set(Math.max(1, Math.round(length / 24)) / length, 1 / height);
          texture.offset.set(0.5, 0);
          maps[id] = texture;
        }
        skin.map = maps[id] ?? null;
        skin.needsUpdate = true;
        frame.color.set(look.frame);
        glow.color.set(look.accent);
      },
    };
  }

  return { body, skin, frame, steel, black, glow, extrude, box, tube, finish };
}
