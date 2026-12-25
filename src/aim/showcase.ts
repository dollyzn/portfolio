import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { BUILD_GUN, type Gun } from "./guns";
import { INSPECT_SECONDS, inspectPose } from "./inspect";
import type { GunId, SkinId } from "./progress";

export type Showcase = ReturnType<typeof mountShowcase>;

/** De três quartos, a pose em que a arma descansa. */
const SHOW = { yaw: -Math.PI / 2 + 0.32, pitch: 0.12, roll: 0 };
const PARTS = ["yaw", "pitch", "roll"] as const;
const LAP = Math.PI * 2;
/** O quanto dá para inclinar a arma arrastando. */
const TILT = 1.2;
/** Distância da câmera ao plano onde a arma fica. */
const FAR = 100;

const mix = (from: number, to: number, part: number) => from + (to - from) * part;
const ease = (part: number) => T.MathUtils.smoothstep(part, 0, 1);
const settle = (part: number) => 1 - (1 - part) ** 4;
const tilted = (pitch: number) => T.MathUtils.clamp(pitch, -TILT, TILT);

/**
 * A arma sozinha, fora do jogo: sai de um cartão da página, vem ao centro de `spot`,
 * gira no arrasto e volta. Só desenha enquanto está à vista.
 */
export function mountShowcase(host: HTMLElement, spot: HTMLElement) {
  const canvas = host.appendChild(document.createElement("canvas"));
  canvas.className = "size-full";
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  const scene = new T.Scene();
  const generator = new T.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  generator.dispose();
  const lamp = new T.DirectionalLight(0xffffff, 2.2);
  lamp.position.set(-1, 2, 3);
  const pivot = new T.Group();
  scene.add(lamp, pivot);
  const camera = new T.PerspectiveCamera(28, 1, 1, FAR * 4);
  camera.position.z = FAR;
  /** A que ainda não foi liberada aparece só em silhueta. */
  const shade = new T.MeshStandardMaterial({ color: 0x15161a, roughness: 0.55, metalness: 0.3 });

  const models: Partial<Record<GunId, { gun: Gun; size: T.Vector3 }>> = {};
  let shown: { gun: Gun; size: T.Vector3 } | null = null;

  const now = { ...SHOW };
  let from = { ...SHOW };
  /** Segundos dentro da animação de inspecionar. */
  let inspecting: number | null = null;
  /** 0 no cartão, 1 no centro. `going` é para que lado está indo. */
  let out = 0;
  let going = 0;
  /** A troca de arma ou de skin, de 0 a 1. */
  let swap = 1;
  let idle = 0;
  const speed = { yaw: 0, pitch: 0 };
  let drag: { id: number; x: number; y: number; at: number } | null = null;
  let card: Element | null = null;
  let onBack = () => {};
  let frame = 0;
  let last: number | null = null;
  let lost = false;
  let view = { w: 1, h: 1 };
  let near = { x: 0, y: 0, w: 1 };
  let far = { x: 0, y: 0, w: 1, h: 1 };

  /** Um pedaço da tela nas medidas da cena. */
  function place(element: Element) {
    const box = element.getBoundingClientRect();
    return {
      x: ((box.x + box.width / 2) / innerWidth - 0.5) * view.w,
      y: (0.5 - (box.y + box.height / 2) / innerHeight) * view.h,
      w: (box.width / innerWidth) * view.w,
      h: (box.height / innerHeight) * view.h,
    };
  }

  function fit() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    const h = 2 * FAR * Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    view = { w: h * camera.aspect, h };
    far = place(spot);
    if (card) near = place(card);
  }

  function turn(delta: number) {
    if (inspecting !== null) {
      inspecting += delta;
      const pose = inspectPose(inspecting / INSPECT_SECONDS);
      const caught = ease(inspecting / 0.45);
      for (const part of PARTS) now[part] = mix(from[part], mix(SHOW[part], pose[part], pose.out), caught);
      if (inspecting < INSPECT_SECONDS) return;
      inspecting = null;
      idle = 0;
    } else if (!drag) {
      now.yaw += speed.yaw * delta;
      now.pitch = tilted(now.pitch + speed.pitch * delta);
      now.roll *= Math.exp(-6 * delta);
      const slow = Math.exp(-3.2 * delta);
      speed.yaw *= slow;
      speed.pitch *= slow;
      idle += delta;
    }
  }

  function draw(time: number) {
    frame = requestAnimationFrame(draw);
    const delta = last === null ? 0 : Math.min(0.05, (time - last) / 1000);
    last = time;
    if (!shown) return;
    const still = reduced.matches;
    if (going) {
      out = still ? Number(going > 0) : T.MathUtils.clamp(out + (going * delta) / (going > 0 ? 0.95 : 0.5), 0, 1);
      if (out === 0 && going < 0) {
        stop();
        onBack();
        return;
      }
      if (out === 1) {
        going = 0;
        if (!still) inspect();
      }
    }
    turn(delta);
    swap = Math.min(1, swap + delta / 0.5);

    const { size } = shown;
    const fly = going < 0 ? ease(out) : settle(out);
    const small = (near.w * 0.6) / size.z;
    const big = Math.min(Math.min(far.w * 0.86, view.h) / size.z, (far.h * 0.6) / size.y);
    const sway = still || drag ? 0 : Math.sin(idle * 0.8) * 0.05 * Math.min(1, idle / 2);
    const kick = still ? 0 : (1 - settle(swap)) * 1.1;
    pivot.position.set(mix(near.x, far.x, fly), mix(near.y, far.y, fly) + Math.sin(fly * Math.PI) * view.h * 0.05, 0);
    pivot.scale.setScalar(mix(small, big, fly) * (still ? 1 : mix(0.94, 1, settle(swap))));
    // No cartão ela aponta para a frente, como no jogo. Volta para a volta mais próxima.
    const ahead = Math.round((now.yaw - SHOW.yaw) / LAP) * LAP;
    pivot.rotation.set(now.pitch * fly, mix(ahead, now.yaw + sway, fly) - kick, now.roll * fly);
    canvas.style.opacity = String(Math.min(1, out * 6));
    renderer.render(scene, camera);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = null;
    going = 0;
    out = 0;
    inspecting = null;
    drag = null;
    canvas.style.opacity = "0";
  }

  function inspect() {
    if (!frame || going) return;
    speed.yaw = speed.pitch = 0;
    // Pelo caminho mais curto, sem desfazer as voltas que a pessoa deu.
    now.yaw -= Math.round((now.yaw - SHOW.yaw) / LAP) * LAP;
    if (reduced.matches) {
      // Sem animação, cada pedido mostra o outro lado.
      const other = Math.abs(now.yaw - SHOW.yaw) < 1;
      Object.assign(now, SHOW);
      if (other) now.yaw += Math.PI;
      return;
    }
    from = { ...now };
    inspecting = 0;
  }

  const listening = new AbortController();
  const { signal } = listening;
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (going || drag) return;
      canvas.setPointerCapture(event.pointerId);
      inspecting = null;
      speed.yaw = speed.pitch = 0;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (drag?.id !== event.pointerId) return;
      const ratio = (Math.PI * 1.5) / Math.min(innerWidth, 900);
      const yaw = (event.clientX - drag.x) * ratio;
      const pitch = (event.clientY - drag.y) * ratio;
      const time = Math.max(0.004, (event.timeStamp - drag.at) / 1000);
      now.yaw += yaw;
      now.pitch = tilted(now.pitch + pitch);
      speed.yaw = reduced.matches ? 0 : mix(speed.yaw, yaw / time, 0.4);
      speed.pitch = reduced.matches ? 0 : mix(speed.pitch, pitch / time, 0.4);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
    },
    { signal },
  );
  const drop = (event: PointerEvent) => {
    if (drag?.id !== event.pointerId) return;
    // Parou antes de soltar: não era um empurrão.
    if (event.timeStamp - drag.at > 90) speed.yaw = speed.pitch = 0;
    drag = null;
    idle = 0;
  };
  canvas.addEventListener("pointerup", drop, { signal });
  canvas.addEventListener("pointercancel", drop, { signal });
  canvas.addEventListener("webglcontextlost", () => (lost = true), { signal });
  addEventListener("resize", () => frame && fit(), { signal });

  return {
    /** A placa de vídeo largou esta tela (o celular faz isso em segundo plano): é preciso montar outra. */
    lost: () => lost,
    wear(id: GunId, skin: SkinId, locked: boolean) {
      let model = models[id];
      if (!model) {
        const gun = BUILD_GUN[id]();
        gun.flash.removeFromParent();
        const box = new T.Box3().setFromObject(gun.root);
        gun.root.position.copy(box.getCenter(new T.Vector3())).negate();
        model = models[id] = { gun, size: box.getSize(new T.Vector3()) };
        pivot.add(gun.root);
      }
      model.gun.setSkin(skin);
      shown = model;
      for (const other of Object.values(models)) other.gun.root.visible = other === model;
      scene.overrideMaterial = locked ? shade : null;
      if (frame && !going) swap = 0;
    },
    enter(origin: Element) {
      stop();
      card = origin;
      Object.assign(now, SHOW);
      speed.yaw = speed.pitch = 0;
      idle = 0;
      swap = 1;
      fit();
      // Prepara os materiais antes de a arma aparecer, para ela não sair do cartão aos trancos.
      renderer.render(scene, camera);
      going = 1;
      frame = requestAnimationFrame(draw);
    },
    leave(done: () => void) {
      if (!frame) return done();
      if (card) near = place(card);
      onBack = done;
      inspecting = null;
      drag = null;
      going = -1;
    },
    inspect,
    stop,
    /** Só os testes olham. */
    state: () => ({ out, going, inspecting: inspecting !== null, yaw: now.yaw }),
    dispose() {
      stop();
      listening.abort();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
