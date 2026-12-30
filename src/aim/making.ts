import * as T from "three";
import { LAYERS, type Chapter } from "./chapters";
import { BUILD_GUN, type Gun } from "./guns";
import type { GunId, SkinId } from "./progress";
import { SKINS } from "./skins";
import { filmSkin } from "./skins/film";
import type { Cloth } from "./skins/sheet";
import { createStudio } from "./studio";
import { disposeTree } from "./worlds/world";

const FULL = LAYERS.length - 1;

export type Making = ReturnType<typeof mountMaking>;
export type Facts = { pieces: number; triangles: number; strokes: number; glows: boolean; painted: number; ms: number };

const REST = { yaw: -Math.PI / 2 + 0.32, pitch: 0.12 };
const LAP = Math.PI * 2;
const FAR = 100;
/** O espaço do nome da skin, no alto do palco. */
const TOP = 56;
const TILT = 1.2;
const mix = (from: number, to: number, part: number) => from + (to - from) * part;
const tilted = (pitch: number) => T.MathUtils.clamp(pitch, -TILT, TILT);

/** Um ponto só: no lugar da camada que ainda não entrou, sem ter que compilar outro material. */
const dot = (r: number, g: number, b: number, isColor = false) => {
  const texture = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  if (isColor) texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
};

type Piece = { mesh: T.Mesh; home: T.Vector3; away: T.Vector3 };
type Model = { gun: Gun; size: T.Vector3; pieces: Piece[]; triangles: number; materials: Set<T.Material> };

/** O palco da página que conta como o jogo foi feito: a arma do jogo, que se abre e se pinta por partes. */
export function mountMaking(host: HTMLElement, boards: { sheet: HTMLCanvasElement; reels: HTMLCanvasElement[]; strips: HTMLElement[] }) {
  const canvas = host.appendChild(document.createElement("canvas"));
  canvas.className = "absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing";
  const { renderer, scene, pivot } = createStudio(canvas);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const camera = new T.PerspectiveCamera(24, 1, 1, FAR * 4);
  camera.position.z = FAR;
  const bare = { map: dot(154, 157, 163, true), normalMap: dot(128, 128, 255), rough: dot(0, 191, 0), emissiveMap: dot(0, 0, 0, true) };

  const models: Partial<Record<GunId, Model>> = {};
  let shown: Model | null = null;
  let skin: SkinId = "grafite";
  /** O que a skin pôs em cada material, para devolver camada por camada. */
  let dressed = new Map<T.Material, { cloth?: Cloth; color: number }>();
  let film: ReturnType<typeof filmSkin> | null = null;
  let chapter: Chapter = "inicio";
  let layer = FULL;
  let open = 0;
  let wire = false;
  let painted = 0;
  let spent = 0;

  function build(id: GunId): Model {
    const gun = BUILD_GUN[id]();
    gun.flash.removeFromParent();
    const box = new T.Box3().setFromObject(gun.root);
    const middle = box.getCenter(new T.Vector3());
    const heart = gun.root.children[0].worldToLocal(middle.clone());
    const pieces: Piece[] = [];
    const materials = new Set<T.Material>();
    let triangles = 0;
    gun.root.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return;
      const { index, attributes } = mesh.geometry;
      triangles += (index?.count ?? attributes.position.count) / 3;
      materials.add(mesh.material);
      mesh.geometry.computeBoundingBox();
      mesh.updateMatrix();
      const at = mesh.geometry.boundingBox!.getCenter(new T.Vector3()).applyMatrix4(mesh.matrix);
      const from = at.clone().sub(heart);
      // Para longe do centro. As pecinhas dos lados saltam para o lado delas.
      const away = new T.Vector3(from.x * 0.42, from.y * 1.05 + Math.sign(from.y) * 0.8, Math.abs(at.z) > 0.1 ? at.z * 3.4 : 0);
      pieces.push({ mesh, home: mesh.position.clone(), away });
    });
    gun.root.position.copy(middle).negate();
    pivot.add(gun.root);
    return { gun, size: box.getSize(new T.Vector3()), pieces, triangles, materials };
  }

  /** Mostra as camadas até a escolhida. Fora desse capítulo, a pintura aparece inteira. */
  function dress() {
    if (!shown) return;
    const level = chapter === "camadas" ? layer : FULL;
    const look = SKINS[skin];
    for (const material of shown.materials) {
      const { cloth, color } = dressed.get(material)!;
      if (material instanceof T.MeshBasicMaterial) material.color.setHex(level >= 4 ? color : 0x15161a);
      if (!(material instanceof T.MeshStandardMaterial)) continue;
      material.wireframe = chapter === "pecas" && wire;
      if (!cloth) {
        material.color.setHex(level >= 1 ? color : 0x6f7278);
        continue;
      }
      material.map = level >= 1 ? cloth.map : bare.map;
      material.normalMap = level >= 2 ? cloth.normalMap : bare.normalMap;
      material.roughnessMap = material.metalnessMap = level >= 3 ? cloth.roughnessMap : bare.rough;
      material.emissiveMap = level >= 4 ? cloth.emissiveMap : bare.emissiveMap;
      if (material instanceof T.MeshPhysicalMaterial) {
        // Quase zero, e não zero: assim o material continua o mesmo para a placa de vídeo.
        const coat = level >= 5 ? 1 : 0.001;
        material.clearcoat = (look.varnish ?? 0.3) * coat;
        material.iridescence = (look.pearl ?? 0) * coat;
      }
    }
    lay(level);
  }

  const paper = () => [...dressed].find(([material]) => material instanceof T.MeshPhysicalMaterial)![1].cloth!;
  const drawn = (texture: T.Texture) => (texture.image instanceof HTMLCanvasElement ? texture.image : null);

  /** A folha de verdade, como vai para a placa de vídeo. */
  function lay(level: number) {
    const { map, normalMap, roughnessMap, emissiveMap } = paper();
    const whole = drawn(map)!;
    const { sheet } = boards;
    sheet.width = 1024;
    sheet.height = Math.round((sheet.width * whole.height) / whole.width);
    const pen = sheet.getContext("2d")!;
    pen.fillRect(0, 0, sheet.width, sheet.height);
    const image = level > 0 && drawn([map, map, normalMap, roughnessMap, emissiveMap, map][level]);
    if (image) pen.drawImage(image, 0, 0, sheet.width, sheet.height);
  }

  /** A pintura só é filmada quando alguém chega na parte dela. */
  function shoot() {
    if (film || chapter !== "pincel" || !shown) return;
    film = filmSkin(skin, shown.gun.bounds);
    film.rewind(boards.reels);
  }

  const facts = (): Facts => ({
    pieces: shown?.pieces.length ?? 0,
    triangles: shown?.triangles ?? 0,
    strokes: film?.strokes ?? 0,
    glows: shown !== null && drawn(paper().emissiveMap) !== null,
    painted,
    ms: Math.max(1, Math.round(spent / Math.max(1, painted))),
  });

  // ── Desenho ──
  const now = { ...REST };
  let push = 0;
  let drag: { id: number; x: number; y: number; at: number } | null = null;
  let idle = 0;
  let split = 0;
  let scale = 0;
  let height = 0;
  let last: number | null = null;
  let frame = 0;
  let onScreen = true;
  /** O que as faixas de baixo ocupam do palco. */
  let under = 0;
  let view = { w: 1, h: 1, tall: 1 };

  function fit() {
    const { clientWidth: width, clientHeight: tall } = host;
    if (!width || !tall) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, tall, false);
    camera.aspect = width / tall;
    camera.updateProjectionMatrix();
    const h = 2 * FAR * Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    view = { w: h * camera.aspect, h, tall };
    under = Math.max(0, ...boards.strips.map((strip) => strip.offsetHeight));
  }

  function draw(time: number) {
    frame = onScreen && !document.hidden ? requestAnimationFrame(draw) : 0;
    const delta = last === null ? 0.016 : Math.min(0.05, (time - last) / 1000);
    last = time;
    if (!shown) return;
    const still = reduced.matches;
    const glide = (from: number, to: number, pace: number) => (still ? to : mix(from, to, 1 - Math.exp(-pace * delta)));

    split = glide(split, chapter === "pecas" ? open : 0, 5);
    for (const { mesh, home, away } of shown.pieces) mesh.position.copy(home).addScaledVector(away, split);
    if (!drag) {
      now.yaw += push * delta;
      push *= Math.exp(-3 * delta);
      idle += delta;
      // Largada por um tempo, volta para a pose dela pelo caminho mais curto.
      if (idle > 4) {
        now.yaw = glide(now.yaw, REST.yaw + Math.round((now.yaw - REST.yaw) / LAP) * LAP, 1.6);
        now.pitch = glide(now.pitch, REST.pitch, 1.6);
      }
    }
    const { size } = shown;
    const free = (view.tall - under - TOP) / view.tall;
    const wide = (view.w * 0.84) / size.z / mix(1, 1.34, split);
    const high = (view.h * free * 0.8) / size.y / mix(1, 1.92, split);
    scale = glide(scale, Math.min(wide, high), 7);
    height = glide(height, ((under - TOP) / 2 / view.tall) * view.h, 7);
    const sway = still || drag ? 0 : Math.sin(time / 1500) * 0.16;
    pivot.scale.setScalar(Math.max(scale, 0.001));
    pivot.position.y = height;
    pivot.rotation.set(now.pitch, now.yaw + sway, 0);
    renderer.render(scene, camera);
  }
  function wake() {
    if (frame) return;
    last = null;
    frame = requestAnimationFrame(draw);
  }

  const listening = new AbortController();
  const { signal } = listening;
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (drag) return;
      canvas.setPointerCapture(event.pointerId);
      push = 0;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (drag?.id !== event.pointerId) return;
      const yaw = (event.clientX - drag.x) * 0.009;
      now.yaw += yaw;
      // No toque, arrastar para cima e para baixo rola a página.
      if (event.pointerType !== "touch") now.pitch = tilted(now.pitch + (event.clientY - drag.y) * 0.007);
      push = reduced.matches ? 0 : mix(push, yaw / Math.max(0.004, (event.timeStamp - drag.at) / 1000), 0.4);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
    },
    { signal },
  );
  const drop = (event: PointerEvent) => {
    if (drag?.id !== event.pointerId) return;
    // Parou antes de soltar: não era um empurrão.
    if (event.timeStamp - drag.at > 90) push = 0;
    drag = null;
    idle = 0;
  };
  canvas.addEventListener("pointerup", drop, { signal });
  canvas.addEventListener("pointercancel", drop, { signal });
  document.addEventListener("visibilitychange", wake, { signal });
  const resize = new ResizeObserver(() => {
    fit();
    // Mudar o tamanho apaga o canvas: desenha antes de a tela aparecer vazia.
    if (shown) renderer.render(scene, camera);
  });
  for (const element of [host, ...boards.strips]) resize.observe(element);
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) wake();
  });
  visibility.observe(host);

  return {
    facts,
    wear(id: GunId, next: SkinId) {
      const model = (models[id] ??= build(id));
      const before = performance.now();
      if (model.gun.setSkin(next)) {
        painted++;
        spent += performance.now() - before;
      }
      shown = model;
      skin = next;
      film = null;
      for (const other of Object.values(models)) other.gun.root.visible = other === model;
      dressed = new Map();
      for (const material of model.materials) {
        const { map, normalMap, roughnessMap, metalnessMap, emissiveMap, color } = material as T.MeshStandardMaterial;
        const cloth = map && normalMap && roughnessMap && metalnessMap && emissiveMap ? { map, normalMap, roughnessMap, metalnessMap, emissiveMap } : undefined;
        dressed.set(material, { cloth, color: color.getHex() });
      }
      dress();
      shoot();
      wake();
    },
    enter(next: Chapter) {
      chapter = next;
      shoot();
      dress();
    },
    /** Mostra até esta camada, na ordem de `LAYERS`. */
    peel(next: number) {
      layer = next;
      dress();
    },
    /** Abre a arma, de 0 a 1. */
    open(next: number) {
      open = next;
    },
    wire(next: boolean) {
      wire = next;
      dress();
    },
    /** Leva o filme até `part`, de 0 a 1, e devolve quantas pinceladas já foram dadas. */
    seek: (part: number) => film?.seek(boards.reels, part) ?? 0,
    /** Só os testes olham. */
    state: () => ({ chapter, layer, split, skin, yaw: now.yaw }),
    dispose() {
      cancelAnimationFrame(frame);
      onScreen = false;
      listening.abort();
      resize.disconnect();
      visibility.disconnect();
      for (const { gun } of Object.values(models)) {
        gun.dispose();
        disposeTree(gun.root);
      }
      scene.environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
