import * as T from "three";
import type { SkinId } from "../progress";
import { SKINS } from "../skins";
import { discard, layout, sheet, tile, TILE, type Bounds, type Cloth } from "../skins/sheet";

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
  /** O que gira em volta do zero da arma: é a argola da faca. */
  body: T.Object3D;
  /** O meio da arma, quando não é perto do zero. */
  center?: Point;
  /** Como ela descansa na mão, se não for apontando para a frente. `tilt` levanta a ponta. */
  rest?: { pitch: number; yaw: number; tilt: number };
  /** As medidas da pintura: a faixa do desenho e o ponto livre de peças. */
  bounds: Bounds;
  /** Veste a skin. `true` se ela foi pintada agora, e `false` se já estava guardada. */
  setSkin(id: SkinId): boolean;
  /** Solta as skins guardadas. As peças saem com a cena. */
  dispose(): void;
};
/** `foto` é para as miniaturas: a mesma pintura, bem menor. */
export type Detail = "mao" | "foto";

/** Quantas skins cada arma guarda prontas. As outras saem da memória da placa. */
const KEPT = 3;

const widthOf = (detail: Detail) => {
  const phone = matchMedia("(pointer: coarse)").matches;
  if (detail === "foto") return phone ? 512 : 768;
  return phone ? 1024 : 2048;
};

/**
 * Peças para montar uma arma em código: perfis 2D extrudados, caixas e tubos.
 * +x é a frente, z é a largura; no fim o grupo gira para -z, que é para onde a câmera olha.
 * `band` é a altura do corpo pintado, onde o desenho da skin cabe inteiro, e `focus` é
 * onde, da traseira à frente, nenhuma peça fica por cima dele.
 */
export function createKit(band: [number, number], focus: number, detail: Detail = "mao") {
  const body = new T.Group();
  const skin = new T.MeshPhysicalMaterial({ roughness: 1, metalness: 1, emissive: 0xffffff, vertexColors: true });
  const frame = new T.MeshStandardMaterial({ roughness: 1, metalness: 1, emissive: 0xffffff });
  const trim = new T.MeshStandardMaterial();
  const steel = new T.MeshStandardMaterial();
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

  /** Os vértices de cada peça de um material, já na posição dela na arma. */
  function* vertices(material: T.Material) {
    const spot = new T.Vector3();
    const facing = new T.Vector3();
    for (const mesh of body.getObjectsByProperty("material", material) as T.Mesh[]) {
      mesh.updateMatrix();
      const { position, normal, uv } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        spot.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix);
        facing.fromBufferAttribute(normal, i);
        yield { mesh, i, uv, spot, facing };
      }
    }
  }

  /** O desenho acompanha a arma inteira, e não cada peça: uma folha só, dobrada por cima dela. */
  function wrap(): Bounds {
    const area = new T.Box3();
    for (const { spot } of vertices(skin)) area.expandByPoint(spot);
    const bounds: Bounds = { x: [area.min.x, area.max.x], y: [area.min.y, area.max.y], z: area.max.z, band, focus };
    const width = widthOf(detail);
    const { side, top, first, middle, last, height } = layout(bounds, width);
    for (const { mesh, i, uv, spot, facing } of vertices(skin)) {
      const flat = Math.abs(facing.z) < 0.05;
      const above = Math.abs(facing.y) > (flat ? 0.3 : 0.8);
      const down = above
        ? middle + ((area.max.z - spot.z) / (area.max.z * 2)) * top
        : (facing.z < -0.05 ? last : first) + ((area.max.y - spot.y) / (area.max.y - area.min.y)) * side;
      uv.setXY(i, (spot.x - area.min.x) / (area.max.x - area.min.x), 1 - down / height);
      // As quinas pegam mais luz, como tinta gasta de tanto uso.
      const { geometry } = mesh;
      if (!geometry.attributes.color) geometry.setAttribute("color", new T.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(1), 3));
      const corner = Math.abs(facing.z);
      if (corner > 0.3 && corner < 0.94) geometry.attributes.color.setXYZ(i, 1.28, 1.28, 1.28);
    }
    for (const { i, uv, spot, facing } of vertices(frame)) {
      const [x, y, z] = [Math.abs(facing.x), Math.abs(facing.y), Math.abs(facing.z)];
      const [across, up] = z >= x && z >= y ? [spot.x, spot.y] : y >= x ? [spot.x, spot.z] : [spot.z, spot.y];
      uv.setXY(i, across / TILE, up / TILE);
    }
    return bounds;
  }

  /** Sem `muzzle`, não tem cano nem clarão. */
  function finish(muzzle: Point | null, parts: Pick<Gun, "slide" | "travel" | "hold" | "show" | "center" | "rest">): Gun {
    const bounds = wrap();
    let flash = new T.Object3D();
    if (muzzle) {
      const bore = new T.Mesh(new T.CircleGeometry(0.42, 24), black);
      bore.rotation.y = Math.PI / 2;
      bore.position.set(muzzle[0] + 0.02, muzzle[1], 0);
      flash = new T.Mesh(new T.SphereGeometry(0.9, 12, 8), new T.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.9 }));
      flash.position.set(muzzle[0] + 1, muzzle[1], 0);
      flash.scale.set(1.7, 0.8, 0.8);
      body.add(bore);
    }
    flash.visible = false;
    body.add(flash);
    body.rotation.y = Math.PI / 2;
    const root = new T.Group();
    root.add(body);

    const kept = new Map<SkinId, [body: Cloth, grip: Cloth]>();
    return {
      root,
      body,
      flash,
      bounds,
      ...parts,
      setSkin(id) {
        const look = SKINS[id];
        const ready = kept.get(id);
        const cloths: [Cloth, Cloth] = ready ?? [sheet(look.body, bounds, widthOf(detail), look.reads === true), tile(look.grip, detail === "foto" ? 128 : 512)];
        // A usada por último vai para o fim da fila.
        kept.delete(id);
        kept.set(id, cloths);
        for (const [old, worn] of kept) {
          if (kept.size <= KEPT) break;
          worn.forEach(discard);
          kept.delete(old);
        }
        Object.assign(skin, cloths[0]);
        Object.assign(frame, cloths[1]);
        skin.emissiveIntensity = frame.emissiveIntensity = look.power ?? 1.4;
        skin.clearcoat = look.varnish ?? 0.3;
        skin.clearcoatRoughness = 0.18;
        skin.iridescence = look.pearl ?? 0;
        trim.color.set(look.trim.color);
        trim.metalness = look.trim.metal;
        trim.roughness = look.trim.rough;
        steel.color.set(look.steel?.color ?? 0x8d949f);
        steel.metalness = look.steel?.metal ?? 0.95;
        steel.roughness = look.steel?.rough ?? 0.28;
        glow.color.set(look.accent);
        skin.needsUpdate = frame.needsUpdate = true;
        return !ready;
      },
      dispose() {
        for (const cloths of kept.values()) cloths.forEach(discard);
        kept.clear();
      },
    };
  }

  return { body, skin, frame, trim, steel, black, glow, extrude, box, tube, finish };
}
