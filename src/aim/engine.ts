import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildPistol } from "./pistol";
import { ROUND, summarize, type RoundResult, type SkinId } from "./progress";
import { buildRange } from "./range";
import { createSound } from "./sound";

export type Phase = "idle" | "play" | "paused" | "end";
export type Snapshot = { phase: Phase; hits: number; misses: number };
export type Engine = ReturnType<typeof mountEngine>;

type Callbacks = { onChange: (now: Snapshot) => void; onEnd: (result: RoundResult) => void; onFrame: (image: string) => void };

const EYE = 1.65;
/** Até onde a câmera gira, em radianos: mantém a sala sempre no quadro. */
const MAX = { yaw: 0.75, pitch: 0.4 };
const { clamp, lerp, randFloat } = T.MathUtils;

/**
 * Treino em primeira pessoa. Com mouse, prende o cursor (como num FPS) e, se o
 * navegador negar, a mira segue a posição dele. No toque, o tiro vai onde o dedo encostou.
 */
export function mountEngine(canvas: HTMLCanvasElement, { onChange, onEnd, onFrame }: Callbacks) {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!context) throw new Error("Sem WebGL 2");
  const renderer = new T.WebGLRenderer({ canvas, context });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new T.Scene();
  scene.background = new T.Color(0x0d0f13);
  scene.fog = new T.Fog(0x0d0f13, 12, 34);
  const generator = new T.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  generator.dispose();
  buildRange(scene);

  const camera = new T.PerspectiveCamera(58, 1, 0.05, 60);
  camera.position.set(0, EYE, 0);
  camera.rotation.order = "YXZ";
  scene.add(camera);
  const gun = buildPistol();
  gun.setSkin("grafite");
  const key = new T.PointLight(0xffffff, 0.9, 3, 1.5);
  key.position.set(-0.1, 0.12, 0.15);
  const muzzle = new T.PointLight(0xa9ccff, 0, 6, 1.5);
  muzzle.position.set(0.16, -0.1, -0.7);
  camera.add(gun.root, key, muzzle);

  const target = new T.Mesh(
    new T.SphereGeometry(1, 40, 28),
    new T.MeshStandardMaterial({ color: 0x1467ff, emissive: 0x0a55ff, emissiveIntensity: 1.5, roughness: 0.55, envMapIntensity: 0.3 }),
  );
  target.visible = false;
  scene.add(target);

  const shardMaterial = new T.MeshBasicMaterial({ color: 0x8dc0ff, transparent: true });
  const shardGeometry = new T.IcosahedronGeometry(0.07, 0);
  const shards = Array.from({ length: 18 }, () => {
    const mesh = new T.Mesh(shardGeometry, shardMaterial);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, speed: new T.Vector3() };
  });

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sound = createSound();
  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();

  let phase: Phase = "idle";
  let times: number[] = [];
  let misses = 0;
  let born = 0;
  let pausedAt = 0;
  let yaw = 0;
  let pitch = 0;
  let recoil = 0;
  let shardLife = 0;
  let spin = 0.55;
  /** 0 = na mão, 1 = exposta de lado. */
  let display = 1;
  let locked = false;
  let sensitivity = 1;
  let frameId = 0;
  let last = 0;
  let onScreen = true;
  let disposed = false;

  const report = () => onChange({ phase, hits: times.length, misses });
  const aim = () => camera.rotation.set(pitch + (reduced.matches ? 0 : recoil * 0.012), yaw, 0);
  const release = () => {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  };

  function spawn() {
    const before = target.position.clone();
    const reach = clamp(camera.aspect * 2.6, 1.5, 4.8);
    do target.position.set(randFloat(-reach, reach), randFloat(1.3, 3.7), randFloat(-12.5, -9));
    while (target.position.distanceTo(before) < 1.6);
    target.scale.setScalar(randFloat(0.26, 0.42));
    target.visible = true;
    born = performance.now();
  }

  function lock() {
    // Pode ser negado (iframe, Esc há pouco): aí a mira segue o cursor.
    if (matchMedia("(pointer: fine)").matches) Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
  }

  /** Guarda a última cena de jogo: é ela que o cartão da home mostra depois. */
  function capture() {
    renderer.render(scene, camera);
    const small = document.createElement("canvas");
    small.width = Math.min(960, canvas.width);
    small.height = Math.round((small.width * canvas.height) / canvas.width);
    small.getContext("2d")?.drawImage(canvas, 0, 0, small.width, small.height);
    onFrame(small.toDataURL("image/jpeg", 0.8));
  }

  function start() {
    phase = "play";
    times = [];
    misses = 0;
    yaw = 0;
    pitch = 0;
    spawn();
    report();
    lock();
    wake();
  }

  function pause() {
    if (phase !== "play") return;
    phase = "paused";
    pausedAt = performance.now();
    capture();
    release();
    report();
  }

  function resume() {
    if (phase !== "paused") return;
    phase = "play";
    born += performance.now() - pausedAt;
    lock();
    report();
    wake();
  }

  function finish() {
    target.visible = false;
    capture();
    phase = "end";
    release();
    report();
    wake();
  }

  function shoot(x: number, y: number) {
    if (phase !== "play") return;
    const now = performance.now();
    camera.updateMatrixWorld();
    target.updateMatrixWorld();
    raycaster.setFromCamera(pointer.set(x, y), camera);
    const hit = raycaster.intersectObject(target).length > 0;
    sound.shot();
    recoil = 1;
    if (!reduced.matches) {
      gun.flash.visible = true;
      muzzle.intensity = 3;
    }
    if (!hit) {
      misses++;
      report();
      return;
    }
    sound.hit();
    times.push(now - born);
    if (!reduced.matches) {
      shardLife = 1;
      for (const { mesh, speed } of shards) {
        mesh.position.copy(target.position);
        mesh.visible = true;
        speed.set(randFloat(-3, 3), randFloat(-1, 4), randFloat(-1, 3));
      }
    }
    if (times.length < ROUND) {
      spawn();
      report();
    } else {
      onEnd(summarize(times, misses));
      finish();
    }
  }

  /** Posição do evento na tela, de -1 a 1. */
  const normalized = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2] as const;
  };

  function onMove(event: PointerEvent) {
    if (phase !== "play" || event.pointerType === "touch") return;
    if (locked) {
      yaw = clamp(yaw - event.movementX * 0.0011 * sensitivity, -MAX.yaw, MAX.yaw);
      pitch = clamp(pitch - event.movementY * 0.0011 * sensitivity, -MAX.pitch, MAX.pitch);
    } else {
      const [x, y] = normalized(event);
      yaw = -x * 0.62;
      pitch = y * 0.32;
    }
  }

  function onDown(event: PointerEvent) {
    if (phase !== "play" || event.button > 0) return;
    event.preventDefault();
    if (event.pointerType === "touch") return shoot(...normalized(event));
    if (!locked) lock();
    onMove(event);
    aim();
    shoot(0, 0);
  }

  const onLock = () => {
    locked = document.pointerLockElement === canvas;
    // Vale mesmo se prendeu e soltou antes de este aviso chegar.
    if (!locked) pause();
  };

  /** Com o cursor preso, o Esc é do navegador e chega como `pointerlockchange`. */
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    // Este Esc é da pausa, mesmo se o navegador o entregar logo depois de soltar o cursor. O próximo fecha a tela.
    if (phase === "play" || (phase === "paused" && performance.now() - pausedAt < 400)) event.preventDefault();
    pause();
  };

  function animateShards(delta: number) {
    if (shardLife <= 0) return;
    shardLife -= delta * 2.4;
    shardMaterial.opacity = Math.max(0, shardLife);
    for (const { mesh, speed } of shards) {
      speed.y -= delta * 9;
      mesh.position.addScaledVector(speed, delta);
      mesh.rotation.x += delta * 9;
      mesh.visible = shardLife > 0;
    }
  }

  function placeGun(delta: number) {
    const goal = phase === "play" || phase === "paused" ? 0 : 1;
    display = reduced.matches ? goal : display + (goal - display) * Math.min(1, delta * 9);
    if (goal === 1 && !reduced.matches) spin += delta * 0.35;
    const kick = reduced.matches ? 0 : recoil;
    const narrow = camera.aspect < 1;
    gun.root.position.set(
      lerp(narrow ? 0.09 : 0.17, narrow ? 0 : 0.17, display),
      lerp(-0.17, narrow ? 0.12 : 0.035, display),
      lerp(-0.44, narrow ? -0.5 : -0.42, display) + kick * 0.035,
    );
    gun.root.rotation.set(
      lerp(0.02, 0.06, display) + kick * 0.13,
      lerp(0.05, -Math.PI / 2 + Math.sin(spin) * 0.5, display),
      0,
    );
    gun.slide.position.x = -kick * 1.9;
    return Math.abs(display - goal) < 0.001;
  }

  function frame(now: number) {
    frameId = 0;
    const delta = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    recoil = Math.max(0, recoil - delta * 7);
    if (recoil < 0.72) gun.flash.visible = false;
    muzzle.intensity = Math.max(0, muzzle.intensity - delta * 45);
    if (phase === "idle" || phase === "end") {
      yaw *= 0.9;
      pitch *= 0.9;
    }
    aim();
    const settled = placeGun(delta);
    animateShards(delta);
    renderer.render(scene, camera);
    if (onScreen && (phase === "play" || (phase !== "paused" && !reduced.matches) || !settled)) wake();
  }

  function wake() {
    if (!frameId && !disposed) frameId = requestAnimationFrame(frame);
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width < height ? 74 : 58;
    camera.updateProjectionMatrix();
    wake();
  });
  resize.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) wake();
  });
  visibility.observe(canvas);

  const events = new AbortController();
  canvas.addEventListener("pointermove", onMove, { signal: events.signal });
  canvas.addEventListener("pointerdown", onDown, { signal: events.signal });
  document.addEventListener("pointerlockchange", onLock, { signal: events.signal });
  document.addEventListener("keydown", onKey, { signal: events.signal });
  // Trocou de aba, abriu o console ou clicou fora da sala.
  canvas.addEventListener("blur", pause, { signal: events.signal });

  return {
    start,
    pause,
    resume,
    setSkin(id: SkinId) {
      gun.setSkin(id);
      wake();
    },
    setSound: sound.setEnabled,
    setSensitivity(value: number) {
      sensitivity = value;
    },
    /** Ângulo do alvo atual, para os testes de ponta a ponta mirarem. */
    bearing() {
      const { x, y, z } = target.position;
      return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y - EYE, Math.hypot(x, z)) };
    },
    dispose() {
      if (phase === "play") capture();
      disposed = true;
      cancelAnimationFrame(frameId);
      release();
      events.abort();
      resize.disconnect();
      visibility.disconnect();
      sound.dispose();
      scene.environment?.dispose();
      scene.traverse((object) => {
        if (!(object instanceof T.Mesh)) return;
        object.geometry.dispose();
        for (const material of [object.material].flat() as (T.Material & { map?: T.Texture | null })[]) {
          material.map?.dispose();
          material.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
