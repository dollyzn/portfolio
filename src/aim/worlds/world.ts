import * as T from "three";
import type { Season } from "@/lib/season";
import type { SecretId } from "../progress";
import type { Sound } from "../sound";

/** O que um cenário conta para o jogo. Os segredos liberam coisas; o resto é só recado. */
export type WorldEvent = SecretId | "leviata-perto" | "explosao" | "pastel";

export type WorldContext = {
  /** A festa do momento, se houver. */
  season: Season | null;
  /** O tema do site: no escuro, o mundo de blocos anoitece. */
  night: boolean;
  sound: Sound;
  emit(event: WorldEvent): void;
  burst(at: T.Vector3, color: number): void;
  shake(): void;
};

/** Algo que dá para acertar além do alvo. Não conta como erro. */
export type Prop = { object: T.Object3D; hit(): void };

export type World = {
  group: T.Group;
  sky: number;
  fog: [near: number, far: number];
  exposure: number;
  /** Quanto a arma reflete do ambiente. */
  reflections: number;
  target: T.Mesh;
  shard: number;
  door: T.Material;
  props: Prop[];
  /** Nível de procurado, de 0 a 3. */
  stars?(): number;
  /** Alguém atirou, em qualquer lugar. */
  noise?(): void;
  /** Começa uma rodada: o que estava no meio do caminho volta para o lugar. */
  reset?(): void;
  update?(seconds: number, delta: number, playing: boolean): void;
};

/** Raio 1: o motor dá o tamanho. */
export const orb = (color: number, emissive: number, intensity = 1.5) =>
  new T.Mesh(
    new T.SphereGeometry(1, 40, 28),
    new T.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.55, envMapIntensity: 0.3 }),
  );

export function disposeTree(root: T.Object3D) {
  root.traverse((object) => {
    if (object instanceof T.InstancedMesh) object.dispose();
    if (!(object instanceof T.Mesh || object instanceof T.Points || object instanceof T.Sprite)) return;
    // Os sprites dividem uma geometria só, que é do Three.js.
    if (!(object instanceof T.Sprite)) object.geometry.dispose();
    for (const material of [object.material].flat() as (T.Material & { map?: T.Texture | null; emissiveMap?: T.Texture | null })[]) {
      material.map?.dispose();
      material.emissiveMap?.dispose();
      material.dispose();
    }
  });
}
