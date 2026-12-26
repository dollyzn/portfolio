import * as T from "three";
import type { Season } from "@/lib/season";
import type { SecretId } from "../progress";
import type { Sound } from "../sound";

/** O que um cenário conta para o jogo. Os segredos liberam coisas; o resto é só recado. */
export type WorldEvent = SecretId | "leviata-perto" | "explosao" | "pastel" | "bomba-plantada" | "bomba-explodiu" | "pipo-pergunta" | "pipo-recusado" | "pipo-atingido" | "estacao-perto" | "estacao-ouviu" | "androide";

export type WorldContext = {
  /** A festa do momento, se houver. */
  season: Season | null;
  /** O tema do site: no escuro, o mundo de blocos anoitece. */
  night: boolean;
  sound: Sound;
  emit(event: WorldEvent): void;
  burst(at: T.Vector3, color: number): void;
  shake(): void;
  /** De que lado da mira está um ponto, de -1 a 1: o som sai de lá. */
  side(at: T.Vector3): number;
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
  /** O corpo do alvo, onde os alvos são robôs. Só a cabeça conta. */
  body?: T.Object3D;
  /** Um número apertado no teclado, em jogo. Diz se era para o cenário. */
  press?(key: string): boolean;
  /** Tiro de luneta que não achou nada por perto. Diz se foi numa coisa lá longe: aí não conta como erro. */
  long?(from: T.Vector3, way: T.Vector3): boolean;
  /** Alguém atirou, em qualquer lugar. */
  noise?(): void;
  /** Começa uma rodada: o que estava no meio do caminho volta para o lugar. */
  reset?(): void;
  /** A tela mudou de forma: traz para a vista o que ficaria de fora. `edge` como em `within`. */
  fit?(edge: number): void;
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
