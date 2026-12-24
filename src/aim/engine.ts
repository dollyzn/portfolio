import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { DOOR, startDrill, type Drill } from "./drills";
import { BUILD_GUN, type Gun } from "./guns";
import { SECRETS, type GunId, type RoundResult, type SkinId, type WorldId } from "./progress";
import { paint } from "./skins";
import { createSound } from "./sound";
import { BUILD_WORLD, disposeTree, type World, type WorldEvent } from "./worlds";

export type Phase = "idle" | "play" | "paused" | "end";
export type Snapshot = { phase: Phase; hits: number; misses: number; left: number; scoped: boolean };
export type GameEvent = WorldEvent | "ace" | "sem-luneta";
export type Engine = ReturnType<typeof mountEngine>;

type Callbacks = {
  onChange(now: Snapshot): void;
  onEnd(result: RoundResult): void;
  onFrame(image: string): void;
  onHit(): void;
  onEvent(event: GameEvent): void;
};
type Loadout = { gun: GunId; world: WorldId; skin: SkinId };

const EYE = 1.65;
/** Até onde a câmera gira, em radianos: mantém o cenário sempre no quadro. */
const MAX = { yaw: 0.75, pitch: 0.4 };
/** Quanto o cursor solto vira a câmera, da ponta ao meio da tela. */
const FREE = { yaw: 0.62, pitch: 0.32 };
const SCOPE = 0.27;
/** Tempo entre tiros com o botão preso, em ms. */
const AUTO: Partial<Record<GunId, number>> = { smg: 72, rifle: 100 };
/** Cinco acertos seguidos neste tempo. */
const ACE = 3300;
const BOARD = { width: 2.5, height: 2.3 };
const { clamp, lerp, randFloat } = T.MathUtils;

/**
 * Treino em primeira pessoa. Com mouse, prende o cursor (como num FPS) e, se o
 * navegador negar, a mira segue a posição dele. No toque, o tiro vai onde o dedo está.
 */
export function mountEngine(canvas: HTMLCanvasElement, loadout: Loadout, { onChange, onEnd, onFrame, onHit, onEvent }: Callbacks) {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!context) throw new Error("Sem WebGL 2");
  const renderer = new T.WebGLRenderer({ canvas, context });
  renderer.toneMapping = T.ACESFilmicToneMapping;

  const scene = new T.Scene();
  const background = new T.Color();
  const fog = new T.Fog(0, 1, 2);
  scene.background = background;
  scene.fog = fog;
  const generator = new T.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  generator.dispose();

  const camera = new T.PerspectiveCamera(58, 1, 0.05, 90);
  camera.position.set(0, EYE, 0);
  camera.rotation.order = "YXZ";
  scene.add(camera);
  const key = new T.PointLight(0xffffff, 0.9, 3, 1.5);
  key.position.set(-0.1, 0.12, 0.15);
  const muzzle = new T.PointLight(0xa9ccff, 0, 6, 1.5);
  muzzle.position.set(0.16, -0.1, -0.7);
  camera.add(key, muzzle);

  const shardMaterial = new T.MeshBasicMaterial({ transparent: true });
  const shardGeometry = new T.IcosahedronGeometry(0.07, 0);
  const shards = Array.from({ length: 18 }, () => {
    const mesh = new T.Mesh(shardGeometry, shardMaterial);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, speed: new T.Vector3() };
  });

  // Rifle: um quadro que guarda a marca de cada bala, para o desenho do recuo aparecer.
  const sheet = paint(512, 470, (g, w, h) => {
    g.fillStyle = "#e9ecf1";
    g.fillRect(0, 0, w, h);
    const pixel = w / BOARD.width;
    for (const [radius, color] of [[0.36, "#1f5fd0"], [0.24, "#e9ecf1"], [0.12, "#1f5fd0"]] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(w / 2, h / 2, radius * pixel, 0, 7);
      g.fill();
    }
    g.strokeStyle = "#a7b0bf";
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
  });
  const board = new T.Mesh(new T.PlaneGeometry(BOARD.width, BOARD.height), new T.MeshStandardMaterial({ map: sheet, roughness: 0.9, envMapIntensity: 0.4 }));
  const marks = new T.InstancedMesh(new T.CircleGeometry(0.035, 10), new T.MeshBasicMaterial({ color: 0x14171c }), 20);
  marks.frustumCulled = false;
  board.add(marks);
  board.visible = false;
  marks.count = 0;
  scene.add(board);

  // Sniper: duas folhas de porta com um vão no meio.
  const doors = [-1, 1].map((side) => {
    const door = new T.Mesh(new T.BoxGeometry(5.6, 3.3, 0.25));
    door.position.set(side * (DOOR.half + 2.8), 1.65, DOOR.z);
    door.visible = false;
    scene.add(door);
    return door;
  });

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sound = createSound();
  const raycaster = new T.Raycaster();
  /** Onde o tiro sai, de -1 a 1: o centro com mouse, o dedo no toque. */
  const point = new T.Vector2();

  let { gun: gunId, skin } = loadout;
  let phase: Phase = "idle";
  let drill: Drill | null = null;
  let pausedAt = 0;
  let pausedFor = 0;
  let yaw = 0;
  let pitch = 0;
  /** O recuo do rifle soma por cima da mira, e some quando o dedo solta. */
  let kickYaw = 0;
  let kickPitch = 0;
  let recoil = 0;
  let shake = 0;
  let shardLife = 0;
  let spin = 0.55;
  /** 0 = na mão, 1 = exposta de lado. */
  let display = 1;
  let locked = false;
  let firing = false;
  let nextShot = 0;
  let lastShot = 0;
  let scoped = false;
  let streak: number[] = [];
  let aced = false;
  let sensitivity = 1;
  let frameId = 0;
  let last = 0;
  let seconds = 0;
  let onScreen = true;
  let disposed = false;
  let reported = "";

  /** Relógio do jogo: não anda com a pausa. */
  const clock = () => performance.now() - pausedFor;
  const report = () => {
    const now: Snapshot = { phase, hits: drill?.hits ?? 0, misses: drill?.misses ?? 0, left: drill?.left ?? 0, scoped };
    const text = JSON.stringify(now);
    if (text === reported) return;
    reported = text;
    onChange(now);
  };
  const release = () => {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  };

  function burst(at: T.Vector3, color: number) {
    if (reduced.matches) return;
    shardLife = 1;
    shardMaterial.color.set(color);
    for (const { mesh, speed } of shards) {
      mesh.position.copy(at);
      mesh.visible = true;
      speed.set(randFloat(-3, 3), randFloat(-1, 4), randFloat(-1, 3));
    }
  }

  let gun: Gun;
  const guns: Partial<Record<GunId, Gun>> = {};
  function hold(id: GunId) {
    gun?.root.removeFromParent();
    gunId = id;
    gun = guns[id] ??= BUILD_GUN[id]();
    gun.setSkin(skin);
    camera.add(gun.root);
  }

  let world: World;
  let worldId: WorldId;
  function enter(id: WorldId) {
    if (world) {
      scene.remove(world.group, world.target);
      disposeTree(world.group);
      disposeTree(world.target);
      world.door.dispose();
    }
    worldId = id;
    world = BUILD_WORLD[id]({
      sound,
      burst,
      emit(event) {
        if (event in SECRETS) sound.secret();
        onEvent(event);
      },
      shake: () => {
        if (!reduced.matches) shake = 1;
      },
    });
    world.target.visible = false;
    background.set(world.sky);
    fog.color.set(world.sky);
    [fog.near, fog.far] = world.fog;
    renderer.toneMappingExposure = world.exposure;
    scene.environmentIntensity = world.reflections;
    for (const door of doors) door.material = world.door;
    scene.add(world.group, world.target);
  }
  hold(gunId);
  enter(loadout.world);

  const zoom = () => (scoped ? SCOPE : 1);
  const aim = () => {
    // O tranco da automática não pode mexer na mira: só o recuo de verdade mexe.
    const jolt = reduced.matches ? 0 : recoil * (AUTO[gunId] ? 0 : 0.012 * zoom()) + Math.sin(seconds * 70) * shake * 0.02;
    camera.rotation.set(pitch + kickPitch + jolt, yaw + kickYaw, 0);
  };

  /** Põe o alvo do treino na cena. */
  function place() {
    const target = drill?.target;
    const rifle = gunId === "rifle";
    const shown = Boolean(target?.visible) && (phase === "play" || phase === "paused");
    world.target.visible = shown && !rifle;
    board.visible = shown && rifle;
    for (const door of doors) door.visible = gunId === "sniper" && (phase === "play" || phase === "paused");
    if (!target) return;
    if (rifle && (board.position.x !== target.x || board.position.y !== target.y)) marks.count = 0;
    (rifle ? board : world.target).position.set(target.x, target.y, target.z);
    if (!rifle) world.target.scale.setScalar(target.r);
  }

  /** O que está na mira agora: o alvo, um segredo, a porta ou nada. */
  function look() {
    if (!drill) return null;
    camera.updateMatrixWorld();
    raycaster.setFromCamera(point, camera);
    const shape = gunId === "rifle" ? board : world.target;
    const props = world.props.map((prop) => prop.object).filter((object) => object.visible);
    const solid = [shape, ...doors, ...props].filter((object) => object.visible);
    for (const object of solid) object.updateMatrixWorld();
    const [first] = raycaster.intersectObjects(solid);
    if (!first) return null;
    const prop = world.props.find(({ object }) => {
      for (let node: T.Object3D | null = first.object; node; node = node.parent) if (node === object) return true;
      return false;
    });
    if (prop) return { prop, hit: false, at: first.point };
    const hit = first.object === board ? Math.hypot(first.point.x - board.position.x, first.point.y - board.position.y) <= drill.target.r : first.object === world.target;
    return { prop: null, hit, at: first.point, board: first.object === board };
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

  function zoomTo(value: boolean) {
    scoped = value;
    fit();
  }

  function start() {
    phase = "play";
    pausedFor = 0;
    yaw = pitch = kickYaw = kickPitch = 0;
    streak = [];
    aced = firing = false;
    nextShot = 0;
    point.set(0, 0);
    drill = startDrill(gunId, { now: clock(), reach: clamp(camera.aspect * 2.6, 1.5, 4.8) });
    marks.count = 0;
    world.reset?.();
    zoomTo(gunId === "sniper");
    place();
    report();
    lock();
    wake();
  }

  function pause() {
    if (phase !== "play") return;
    phase = "paused";
    firing = false;
    pausedAt = performance.now();
    capture();
    release();
    report();
  }

  function resume() {
    if (phase !== "paused") return;
    phase = "play";
    pausedFor += performance.now() - pausedAt;
    lock();
    report();
    wake();
  }

  function finish() {
    if (!drill) return;
    const result = drill.result();
    firing = false;
    world.target.visible = false;
    zoomTo(false);
    capture();
    world.reset?.();
    phase = "end";
    onEnd(result);
    release();
    place();
    report();
    wake();
  }

  /** Volta para a vitrine, quando a pessoa troca de arma ou de cenário. */
  function idle() {
    phase = "idle";
    drill = null;
    world.reset?.();
    firing = false;
    zoomTo(false);
    place();
    release();
    report();
    wake();
  }

  function shoot() {
    const now = clock();
    if (phase !== "play" || !drill?.ready(now)) return;
    aim();
    const seen = look();
    sound.shot(gunId);
    recoil = 1;
    lastShot = now;
    if (!reduced.matches) {
      gun.flash.visible = true;
      muzzle.intensity = 3;
    }
    if (seen?.prop) seen.prop.hit();
    else {
      const hit = seen?.hit ?? false;
      const [x, y, z] = [drill.target.x, drill.target.y, drill.target.z];
      if (seen && "board" in seen && seen.board && marks.count < 20) {
        marks.setMatrixAt(marks.count++, new T.Matrix4().makeTranslation(seen.at.x - board.position.x, seen.at.y - board.position.y, 0.01));
        marks.instanceMatrix.needsUpdate = true;
      }
      const [side, up] = drill.recoil();
      kickYaw += side;
      kickPitch += up;
      drill.shoot(now, hit);
      if (hit) {
        streak.push(now);
        sound.hit(gunId === "pistol" ? streak.length - 1 : 0);
        onHit();
        if (!AUTO[gunId]) burst(new T.Vector3(x, y, z), world.shard);
        if (gunId === "sniper" && !scoped) onEvent("sem-luneta");
        if (gunId === "pistol" && !aced && streak.length >= 5 && now - streak[streak.length - 5] < ACE) {
          aced = true;
          onEvent("ace");
        }
      } else streak = [];
    }
    place();
    if (drill.done) finish();
    else report();
  }

  /** Posição do evento na tela, de -1 a 1. */
  const normalized = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2] as const;
  };

  function onMove(event: PointerEvent) {
    if (phase !== "play") return;
    if (event.pointerType === "touch") return void point.set(...normalized(event));
    if (locked) {
      const turn = 0.0011 * sensitivity * zoom();
      yaw = clamp(yaw - event.movementX * turn, -MAX.yaw, MAX.yaw);
      pitch = clamp(pitch - event.movementY * turn, -MAX.pitch, MAX.pitch);
    } else {
      const [x, y] = normalized(event);
      yaw = -x * FREE.yaw * zoom();
      pitch = y * FREE.pitch * zoom();
    }
  }

  function onDown(event: PointerEvent) {
    if (phase !== "play") return;
    if (event.button === 2 && gunId === "sniper") {
      zoomTo(!scoped);
      return report();
    }
    if (event.button > 0) return;
    event.preventDefault();
    if (event.pointerType === "touch") {
      if (event.isPrimary === false) return;
      point.set(...normalized(event));
    } else {
      if (!locked) lock();
      onMove(event);
    }
    firing = true;
    // A automática atira no próximo quadro, no ritmo dela: clicar rápido não acelera.
    if (AUTO[gunId]) nextShot = Math.max(nextShot, clock());
    else shoot();
  }

  const onUp = () => {
    firing = false;
  };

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
    const { hold: hand, show, root, slide, travel } = gun;
    root.visible = !scoped;
    root.scale.setScalar(lerp(hand.scale, show.scale * (narrow ? 0.8 : 1), display));
    root.position.set(
      lerp(narrow ? hand.x * 0.55 : hand.x, narrow ? 0 : show.x, display),
      lerp(hand.y, narrow ? 0.12 : show.y, display),
      lerp(hand.z, narrow ? -0.5 : show.z, display) + kick * 0.035,
    );
    root.rotation.set(lerp(0.02, 0.06, display) + kick * (AUTO[gunId] ? 0.045 : 0.13), lerp(0.05, -Math.PI / 2 + Math.sin(spin) * 0.5, display), 0);
    slide.position.x = -kick * travel;
    return Math.abs(display - goal) < 0.001;
  }

  /** O treino anda e, com o gatilho preso, a automática atira no ritmo dela. */
  function play(delta: number) {
    if (!drill) return;
    const now = clock();
    const every = AUTO[gunId];
    aim();
    drill.step(now, every !== undefined && gunId === "smg" ? (look()?.hit ?? false) : false, firing);
    place();
    for (let burstOf = 0; every && firing && phase === "play" && nextShot <= now && burstOf < 3; burstOf++) {
      nextShot = Math.max(nextShot + every, now - every * 2);
      shoot();
    }
    if (now - lastShot > 140) {
      const calm = Math.exp(-delta * 9);
      kickYaw *= calm;
      kickPitch *= calm;
    }
    if (phase !== "play") return;
    if (drill.done) finish();
    else report();
  }

  function frame(time: number) {
    frameId = 0;
    const delta = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    if (phase !== "paused") seconds += delta;
    recoil = Math.max(0, recoil - delta * 7);
    shake = Math.max(0, shake - delta * 1.6);
    if (recoil < 0.72) gun.flash.visible = false;
    muzzle.intensity = Math.max(0, muzzle.intensity - delta * 45);
    if (phase === "idle" || phase === "end") {
      yaw *= 0.9;
      pitch *= 0.9;
      kickYaw *= 0.9;
      kickPitch *= 0.9;
    }
    if (phase !== "paused") world.update?.(seconds, delta, phase === "play");
    if (phase === "play") play(delta);
    aim();
    const settled = placeGun(delta);
    animateShards(delta);
    renderer.render(scene, camera);
    if (onScreen && (phase === "play" || (phase !== "paused" && !reduced.matches) || !settled)) wake();
  }

  function wake() {
    if (!frameId && !disposed) frameId = requestAnimationFrame(frame);
  }

  function fit() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    camera.aspect = width / height;
    const wide = width < height ? 74 : 58;
    camera.fov = scoped ? T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(wide / 2)) * SCOPE)) : wide;
    camera.updateProjectionMatrix();
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    fit();
    wake();
  });
  resize.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) wake();
  });
  visibility.observe(canvas);

  const events = new AbortController();
  const { signal } = events;
  canvas.addEventListener("pointermove", onMove, { signal });
  canvas.addEventListener("pointerdown", onDown, { signal });
  window.addEventListener("pointerup", onUp, { signal });
  window.addEventListener("pointercancel", onUp, { signal });
  canvas.addEventListener("contextmenu", (event) => phase === "play" && event.preventDefault(), { signal });
  document.addEventListener("pointerlockchange", onLock, { signal });
  document.addEventListener("keydown", onKey, { signal });
  // Trocou de aba, abriu o console ou clicou fora da sala.
  canvas.addEventListener("blur", pause, { signal });

  return {
    start,
    pause,
    resume,
    setGun(id: GunId) {
      if (id === gunId) return;
      hold(id);
      idle();
    },
    setWorld(id: WorldId) {
      if (id === worldId) return;
      enter(id);
      idle();
    },
    setSkin(id: SkinId) {
      skin = id;
      gun.setSkin(id);
      wake();
    },
    setSound: sound.setEnabled,
    setSensitivity(value: number) {
      sensitivity = value;
    },
    /** Onde pôr o cursor solto para mirar no alvo ou no primeiro segredo visível, de -1 a 1. Só os testes usam. */
    cursor(what: "alvo" | "segredo" = "alvo") {
      const at = new T.Vector3();
      if (what === "alvo") {
        if (!drill?.target.visible) return null;
        at.set(drill.target.x, drill.target.y, drill.target.z);
      } else {
        const prop = world.props.find(({ object }) => object.visible);
        if (!prop) return null;
        new T.Box3().setFromObject(prop.object).getCenter(at);
      }
      const x = -(Math.atan2(-at.x, -at.z) - kickYaw) / (FREE.yaw * zoom());
      const y = (Math.atan2(at.y - EYE, Math.hypot(at.x, at.z)) - kickPitch) / (FREE.pitch * zoom());
      return { x, y };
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
      for (const spare of Object.values(guns)) disposeTree(spare.root);
      disposeTree(scene);
      renderer.dispose();
    },
  };
}
