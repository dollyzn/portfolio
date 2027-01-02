import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Season } from "@/lib/season";
import { dice } from "./challenge";
import { DOOR, startDrill, type Drill } from "./drills";
import { BUILD_GUN, type Gun } from "./guns";
import { INSPECT_SECONDS, inspectPose } from "./inspect";
import { GUN_IDS, SECRETS, type GunId, type HeldId, type RoundResult, type SkinId, type WorldId } from "./progress";
import { TURN } from "./sens";
import { paint } from "./skins";
import { createHits } from "./skins/hits";
import { createMusic, type Track } from "./music";
import { createSound } from "./sound";
import { BUILD_WORLD, disposeTree, type World, type WorldEvent } from "./worlds";

export type Phase = "idle" | "play" | "paused" | "end";
/** A aba do menu: muda onde a arma fica e para onde a câmera olha. */
export type View = "jogar" | "arsenal" | "cenarios" | "ajustes";
export type Snapshot = { phase: Phase; hits: number; misses: number; left: number; scoped: boolean; stars: number; /** A faca está na mão. */ blade: boolean };
export type GameEvent = WorldEvent | "ace" | "sem-luneta" | "konami" | "trapaca";
export type Engine = ReturnType<typeof mountEngine>;

type Callbacks = {
  onChange(now: Snapshot): void;
  onEnd(result: RoundResult): void;
  onFrame(image: string): void;
  onHit(): void;
  onEvent(event: GameEvent): void;
  /** Uma música começou a tocar. */
  onTrack(track: Track): void;
};
/** A skin de cada arma. */
export type Outfit = Record<HeldId, SkinId>;
type Loadout = { gun: GunId; world: WorldId; outfit: Outfit; knife: boolean; season: Season | null; night: boolean };

const EYE = 1.65;
/** Quanto esperar por uma resposta da placa de vídeo, em milésimos. */
const PATIENCE = 3000;
/** Até onde a câmera gira, em radianos: mantém o cenário sempre no quadro. */
const MAX = { yaw: 0.75, pitch: 0.4 };
/** Quanto o cursor solto vira a câmera, da ponta ao meio da tela. */
const FREE = { yaw: 0.62, pitch: 0.32 };
const SCOPE = 0.27;
/** Tempo entre tiros com o botão preso, em ms. */
const AUTO: Partial<Record<GunId, number>> = { smg: 72, rifle: 100 };
/** Cinco acertos seguidos neste tempo. */
const ACE = 3300;
/** As fotos do arsenal, em pixels, e o fundo delas: o mesmo dos quadros da interface. */
const PHOTO = { width: 320, height: 176, color: 0x14171d };
/** Com a interface empilhada, a arma fica um pouco mais longe, no alto. */
const STACKED = { z: -0.5 };
const BOARD = { width: 2.5, height: 2.3 };
const { clamp, lerp, randFloat } = T.MathUtils;

/**
 * Treino em primeira pessoa. Com mouse, prende o cursor (como num FPS) e, se o
 * navegador negar, a mira segue a posição dele. No toque, o tiro vai onde o dedo está.
 */
export function mountEngine(canvas: HTMLCanvasElement, loadout: Loadout, { onChange, onEnd, onFrame, onHit, onEvent, onTrack }: Callbacks) {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!context) throw new Error("Sem WebGL 2");
  const renderer = new T.WebGLRenderer({ canvas, context });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  // Conferir cada material obriga a página a esperar a placa de vídeo.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";

  const scene = new T.Scene();
  const background = new T.Color();
  const fog = new T.Fog(0, 1, 2);
  scene.background = background;
  scene.fog = fog;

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

  // O que sai do alvo muda com a skin.
  const hits = createHits();
  scene.add(hits.points);

  // O halo do alvo: parece que ele ilumina o ar em volta.
  const halo = new T.Sprite(
    new T.SpriteMaterial({
      map: paint(128, 128, (g, w, h) => {
        const glow = g.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w / 2);
        glow.addColorStop(0, "rgba(255,255,255,.6)");
        glow.addColorStop(0.45, "rgba(255,255,255,.16)");
        glow.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = glow;
        g.fillRect(0, 0, w, h);
      }),
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  // Só enfeite: o tiro passa.
  halo.raycast = () => {};
  halo.visible = false;
  scene.add(halo);

  // Cápsulas que a arma cospe, e o rastro das automáticas.
  const brass = new T.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.9, roughness: 0.3 });
  const shell = new T.CylinderGeometry(0.0055, 0.0055, 0.024, 8);
  const casings = Array.from({ length: 12 }, () => {
    const mesh = new T.Mesh(shell, brass);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, speed: new T.Vector3(), life: 0 };
  });
  let nextCasing = 0;
  const tracer = new T.Mesh(new T.BoxGeometry(0.012, 0.012, 1), new T.MeshBasicMaterial({ color: 0xffe9b8, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  tracer.visible = false;
  scene.add(tracer);
  let tracerLife = 0;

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
  const music = createMusic(sound.mix, onTrack);
  const raycaster = new T.Raycaster();
  /** Onde o tiro sai, de -1 a 1: o centro com mouse, o dedo no toque. */
  const point = new T.Vector2();

  let { gun: gunId, outfit, season, night, knife: owned } = loadout;
  /** O que está na câmera, a faca na mão durante a rodada e a faca aberta no arsenal. */
  let held: HeldId;
  let blade = false;
  let exhibit = false;
  /** O giro de quando ela sai: 1 = acabou de sair. E o golpe, com o lado dele. */
  let twirl = 0;
  let slash = 0;
  let swing = 1;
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
  let view: View = "jogar";
  /** Onde a arma está na vitrine; anda até o lugar da aba aberta. */
  const shelf = { x: 0.17, y: 0.035, z: -0.44, zoom: 1 };
  /** O mesmo corte de `wide` no CSS: painéis lado a lado, ou empilhados. */
  const sideBySide = matchMedia("((width >= 64rem) or ((orientation: landscape) and (width >= 40rem) and (height < 34rem)))");
  /** A arma girada com o mouse no arsenal. `held` congela o balanço de vitrine. */
  const turn = { yaw: 0, pitch: 0, speed: 0, held: 0, dragging: false, x: 0, y: 0 };
  /** No menu a câmera passeia um pouco. Em jogo, nunca. */
  const pan = new T.Vector2();
  const pointer = new T.Vector2();
  /** 1 = acabou de trocar de arma, ainda fora do quadro. */
  let draw = 0;
  /** Em que segundo está a animação de inspecionar, ou nada. `shown` é o quanto dela aparece: cai rápido quando um tiro corta. */
  let inspecting: number | null = null;
  let shown = 0;
  const middle = new T.Vector3();
  let posed = inspectPose(0);
  /** O corpo demora um pouco a acompanhar a mira. */
  const sway = new T.Vector2();
  const before = new T.Vector2();
  let locked = false;
  let firing = false;
  let nextShot = 0;
  let lastShot = 0;
  let scoped = false;
  let vibration = true;
  let touching = false;
  /** Vibra o celular de quem joga no toque. Abaixo de uns 20 ms, muito motor nem sai do lugar. Cada chamada troca a anterior: a última, mais forte, é a que fica. */
  const buzz = (pattern: number | number[]) => {
    if (vibration && touching) navigator.vibrate?.(pattern);
  };
  let streak: number[] = [];
  let aced = false;
  let sensitivity = 1;
  /** A abertura vertical da câmera na rodada, quando é a de outro jogo. */
  let opening: number | null = null;
  let frameId = 0;
  let last = 0;
  let seconds = 0;
  let onScreen = true;
  let disposed = false;
  /** A placa de vídeo já preparou os materiais da cena: antes disso, desenhar travaria a página. */
  let ready = false;
  let warming = 0;
  let reported = "";
  /** O quadro anterior foi logo antes deste: dá para medir o ritmo. */
  let going = false;

  /** Relógio do jogo: não anda com a pausa. */
  const clock = () => performance.now() - pausedFor;
  const report = () => {
    const now: Snapshot = { phase, hits: drill?.hits ?? 0, misses: drill?.misses ?? 0, left: drill?.left ?? 0, scoped, stars: world.stars?.() ?? 0, blade };
    const text = JSON.stringify(now);
    if (text === reported) return;
    reported = text;
    music.setLevel(phase === "play" || phase === "paused" ? phase : "menu");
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

  /** O acerto, do jeito da skin. A grafite usa os estilhaços do alvo, e em rajada nem isso. */
  function strike(id: SkinId, at: T.Vector3, share = 1) {
    if (reduced.matches) return;
    if (id !== "grafite") hits.burst(id, at, share);
    else if (share === 1) burst(at, world.shard);
  }

  let gun: Gun;
  /** Quanto espaço a arma na mão pede, na medida em que foi desenhada. */
  let length = 1;
  const guns: Partial<Record<HeldId, Gun>> = {};
  const lengths: Partial<Record<HeldId, number>> = {};
  function lengthOf({ root, flash }: Gun) {
    const parent = flash.parent;
    // O clarão está apagado, mas contaria na medida.
    flash.removeFromParent();
    const { y, z } = new T.Box3().setFromObject(root).getSize(new T.Vector3());
    parent?.add(flash);
    // A pistola é curta e alta: só pelo comprimento, ela ficaria enorme.
    return Math.max(z, y * 1.9);
  }
  /** Põe na câmera o que devia estar nela agora: a arma da rodada ou a faca. */
  function wield() {
    const knife = view === "arsenal" && phase !== "play" ? exhibit : blade;
    const id = knife ? "knife" : gunId;
    if (id === held) return;
    gun?.root.removeFromParent();
    held = id;
    draw = 1;
    twirl = Number(knife);
    slash = 0;
    gun = guns[id] ??= BUILD_GUN[id]();
    length = (lengths[id] ??= lengthOf(gun));
    gun.setSkin(outfit[id]);
    camera.add(gun.root);
  }
  function hold(id: GunId) {
    gunId = id;
    blade = false;
    wield();
  }
  /** Saca a faca, ou guarda. A arma e o treino dela continuam de onde estavam. */
  function drawKnife(out: boolean) {
    if (phase !== "play" || !owned || blade === out) return;
    blade = out;
    firing = false;
    inspecting = null;
    // A sniper volta como começa a rodada: com a luneta aberta. No toque, não tem outro jeito de abrir.
    zoomTo(!out && gunId === "sniper");
    wield();
    if (out) sound.unsheathe();
    else sound.tick();
    report();
  }
  function stab() {
    if (slash > 0.35) return;
    slash = 1;
    swing = -swing;
    inspecting = null;
    sound.slash();
    buzz(20);
  }

  /** De que lado da mira está um ponto, para o som sair de lá. */
  const side = (at: T.Vector3) => {
    const turned = Math.atan2(-at.x, -at.z) - yaw - kickYaw;
    return -Math.sin(turned) * 0.9;
  };
  let world: World;
  /** Abertura da câmera sem a luneta. Em pé, um pouco mais. */
  const field = () => (camera.aspect < 1 ? 74 : 58);
  /** Metade da largura visível a um metro. */
  const edge = () => Math.tan(T.MathUtils.degToRad(field() / 2)) * camera.aspect;
  let worldId: WorldId;
  /** O dia do desafio, se a rodada for um. */
  let day: string | undefined;
  /** Dois tamanhos de tela veem os mesmos alvos no desafio. */
  const DAILY_REACH = 2.4;
  function enter(id: WorldId) {
    if (world) {
      scene.remove(world.group, world.target);
      disposeTree(world.group);
      disposeTree(world.target);
      world.door.dispose();
    }
    worldId = id;
    world = BUILD_WORLD[id]({
      season,
      night,
      sound,
      burst,
      emit(event) {
        if (event in SECRETS) {
          sound.secret();
          buzz([40, 50, 40, 50, 90]);
        }
        onEvent(event);
      },
      shake: () => {
        buzz(280);
        if (!reduced.matches) shake = 1;
      },
      side,
    });
    world.fit?.(edge());
    world.target.visible = false;
    background.set(world.sky);
    fog.color.set(world.sky);
    [fog.near, fog.far] = world.fog;
    renderer.toneMappingExposure = world.exposure;
    scene.environmentIntensity = world.reflections;
    for (const door of doors) door.material = world.door;
    scene.add(world.group, world.target);
    halo.material.color.set(world.shard);
    // A sala entra no clima das festas; os outros cenários ficam com a música deles.
    music.setTrack(id === "sala" && season ? season : id);
  }
  /** Mudou a época ou o tema do site: refaz o cenário, sem derrubar a rodada. */
  function rebuild() {
    enter(worldId);
    void warm();
    place();
    report();
    if (phase === "paused") renderer.render(scene, camera);
    else wake();
  }
  /**
   * Espera a placa de vídeo dar conta do que já foi pedido, sem prender a página: perguntar algo a ela antes disso prende.
   * Depois de muito uso, o navegador às vezes nunca responde. Por isso a espera tem fim: seguir sem a resposta custa
   * no máximo um engasgo, e esperar para sempre deixaria o jogo carregando sem abrir.
   */
  let deaf = false;
  function rest() {
    return new Promise<void>((done) => {
      // Quem não respondeu uma vez não responde mais: não vale esperar de novo.
      if (deaf) return done();
      const fence = context!.fenceSync(context!.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!fence) return done();
      context!.flush();
      const since = performance.now();
      const check = () => {
        const waited = performance.now() - since;
        if (!disposed && waited < PATIENCE && !context!.isContextLost() && context!.getSyncParameter(fence, context!.SYNC_STATUS) !== context!.SIGNALED) return void setTimeout(check, 8);
        deaf = waited >= PATIENCE;
        context!.deleteSync(fence);
        done();
      };
      setTimeout(check, 8);
    });
  }
  const parallel = context.getExtension("KHR_parallel_shader_compile") !== null;
  /** Compila os materiais. Sem compilação paralela, o Three.js reclama no console: aí espera a placa. */
  async function prepare(...what: Parameters<typeof renderer.compile>) {
    if (parallel) return void (await renderer.compileAsync(...what));
    renderer.compile(...what);
    await rest();
  }
  /** Prepara a cena em segundo plano. Enquanto isso, a tela fica no último quadro. */
  async function warm() {
    const turn = ++warming;
    ready = false;
    cancelAnimationFrame(frameId);
    frameId = 0;
    going = false;
    if (!scene.environment) {
      const generator = new T.PMREMGenerator(renderer);
      scene.environment = booth.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
      generator.dispose();
      await rest();
      if (disposed || turn !== warming) return;
    }
    await prepare(scene, camera);
    if (disposed || turn !== warming) return;
    scene.traverse((object) => {
      if (!(object instanceof T.Mesh || object instanceof T.Points || object instanceof T.Sprite)) return;
      for (const { map, normalMap, roughnessMap, emissiveMap } of [object.material].flat()) for (const image of [map, normalMap, roughnessMap, emissiveMap]) if (image) renderer.initTexture(image);
    });
    renderer.initTexture(hits.sheet);
    await rest();
    if (disposed || turn !== warming) return;
    ready = true;
    pace.reset();
    wake();
  }
  /** Deixa as outras armas prontas, uma por vez, para a troca ser na hora. */
  function stock() {
    const id = ([...GUN_IDS, ...(owned ? ["knife"] : [])] as HeldId[]).find((id) => !guns[id]);
    if (!id || disposed) return;
    if (phase !== "play") {
      const spare = (guns[id] = BUILD_GUN[id]());
      spare.setSkin(outfit[id]);
      void prepare(spare.root, camera, scene);
    }
    setTimeout(stock, 250);
  }

  /** Placa lenta: baixa a nitidez aos poucos, só enquanto isso de fato ajudar. */
  const pace = {
    scale: 1,
    frames: [] as number[],
    before: 0,
    done: false,
    reset() {
      this.frames = [];
    },
    ratio() {
      const { clientWidth: width, clientHeight: height } = canvas;
      return Math.max(Math.min(devicePixelRatio, 2) * this.scale, Math.min(devicePixelRatio, 0.75), PHOTO.width / width, PHOTO.height / height);
    },
    measure(took: number) {
      if (this.done) return;
      this.frames.push(took);
      if (this.frames.length < 45) return;
      // Sem os cinco piores: uma travada solta não é placa lenta.
      const usual = this.frames.sort((a, b) => a - b).slice(0, 40).reduce((sum, frame) => sum + frame, 0) / 40;
      this.reset();
      if (this.before && usual > this.before * 0.92) {
        // Não adiantou: o limite não é a placa. Volta um passo e para por aqui.
        this.scale /= 0.8;
        this.done = true;
      } else if (usual > 24 && this.scale > 0.4) {
        this.before = usual;
        this.scale *= 0.8;
      } else {
        this.before = 0;
        return;
      }
      renderer.setPixelRatio(this.ratio());
    },
  };
  hold(gunId);
  enter(loadout.world);

  const zoom = () => (scoped ? SCOPE : 1);
  const aim = () => {
    // O tranco da automática não pode mexer na mira: só o recuo de verdade mexe.
    const jolt = reduced.matches ? 0 : recoil * (AUTO[gunId] ? 0 : 0.012 * zoom()) + Math.sin(seconds * 70) * shake * 0.02;
    camera.rotation.set(pitch + kickPitch + jolt + pan.y, yaw + kickYaw + pan.x, 0);
  };

  /** Onde o alvo estava no quadro anterior. */
  const born = new T.Vector3();
  /** Põe o alvo do treino na cena. */
  function place() {
    const target = drill?.target;
    const rifle = gunId === "rifle";
    const shown = Boolean(target?.visible) && (phase === "play" || phase === "paused");
    world.target.visible = shown && !rifle;
    board.visible = shown && rifle;
    for (const door of doors) door.visible = gunId === "sniper" && (phase === "play" || phase === "paused");
    halo.visible = world.target.visible;
    if (!target) return;
    halo.position.set(target.x, target.y, target.z);
    halo.scale.setScalar(target.r * 5.4);
    if (rifle && (board.position.x !== target.x || board.position.y !== target.y)) marks.count = 0;
    (rifle ? board : world.target).position.set(target.x, target.y, target.z);
    if (!rifle) world.target.scale.setScalar(target.r);
    // Alvo novo: um toque baixinho do lado onde ele nasceu.
    if (phase === "play" && gunId === "pistol" && born.distanceTo(world.target.position) > 1) sound.spawn(side(world.target.position));
    born.copy(world.target.position);
  }

  /** O alvo e o que está preso nele, como o visor do robô. O corpo, não. */
  function onTarget(object: T.Object3D | null): boolean {
    if (!object || object === world.body) return false;
    return object === world.target || onTarget(object.parent);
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
    const hit = first.object === board ? Math.hypot(first.point.x - board.position.x, first.point.y - board.position.y) <= drill.target.r : onTarget(first.object);
    return { prop: null, hit, at: first.point, board: first.object === board };
  }

  function lock() {
    // Pode ser negado (iframe, Esc há pouco): aí a mira segue o cursor.
    if (!matchMedia("(pointer: fine)").matches) return;
    // Sem a aceleração do sistema, a mão faz sempre o mesmo ângulo, como nos FPS. Nem todo navegador deixa.
    const raw = canvas.requestPointerLock?.({ unadjustedMovement: true }) as Promise<void> | undefined;
    raw?.catch((error: DOMException) => (error.name === "NotSupportedError" ? canvas.requestPointerLock() : undefined))?.catch(() => {});
  }

  /** Guarda a última cena de jogo: é ela que o cartão da home mostra depois. */
  function capture(now = false) {
    renderer.render(scene, camera);
    const small = document.createElement("canvas");
    small.width = Math.min(960, canvas.width);
    small.height = Math.round((small.width * canvas.height) / canvas.width);
    small.getContext("2d")?.drawImage(canvas, 0, 0, small.width, small.height);
    if (now) return onFrame(small.toDataURL("image/jpeg", 0.8));
    small.toBlob(
      (blob) => {
        if (!blob) return;
        const reader = new FileReader();
        reader.onload = () => onFrame(reader.result as string);
        reader.readAsDataURL(blob);
      },
      "image/jpeg",
      0.8,
    );
  }

  function zoomTo(value: boolean) {
    scoped = value;
    fit();
  }

  function start(daily?: string) {
    day = daily;
    blade = false;
    if (day) gunId = "pistol";
    music.begin();
    pan.set(0, 0);
    turn.dragging = false;
    phase = "play";
    wield();
    pausedFor = 0;
    yaw = pitch = kickYaw = kickPitch = 0;
    streak = [];
    aced = firing = false;
    inspecting = null;
    nextShot = 0;
    point.set(0, 0);
    const bots = Boolean(world.body) && !day;
    if (world.body) world.body.visible = bots;
    const reach = clamp(camera.aspect * 2.6, 1.5, 4.8);
    drill = startDrill(gunId, day ? { now: clock(), reach: DAILY_REACH, random: dice(day) } : { now: clock(), reach, bots });
    born.set(0, 0, 0);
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
    inspecting = null;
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
    const result: RoundResult = { ...drill.result(), day };
    firing = false;
    world.target.visible = false;
    zoomTo(false);
    capture();
    world.reset?.();
    phase = "end";
    blade = false;
    wield();
    fit();
    onEnd(result);
    release();
    place();
    report();
    wake();
  }

  /** Volta para a vitrine, quando a pessoa troca de arma ou de cenário. */
  function idle() {
    phase = "idle";
    blade = false;
    wield();
    drill = null;
    world.reset?.();
    firing = false;
    zoomTo(false);
    place();
    release();
    report();
    wake();
  }

  function eject(to: T.Vector3 | undefined) {
    if (reduced.matches || scoped) return;
    const from = gun.root.getWorldPosition(new T.Vector3());
    const right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const casing = casings[nextCasing++ % casings.length];
    casing.life = 0.7;
    casing.mesh.visible = true;
    casing.mesh.position.copy(from).addScaledVector(right, 0.012).add(new T.Vector3(0, 0.03, -0.02));
    casing.speed.copy(right).multiplyScalar(randFloat(0.8, 1.3)).add(new T.Vector3(0, randFloat(1, 1.5), randFloat(0, 0.3)));
    if (!AUTO[gunId]) setTimeout(() => !disposed && sound.shell(), 420);
    if (!AUTO[gunId]) return;
    const start = gun.flash.getWorldPosition(new T.Vector3());
    const end = to ?? raycaster.ray.at(40, new T.Vector3());
    tracer.position.lerpVectors(start, end, 0.5);
    tracer.lookAt(end);
    tracer.scale.z = start.distanceTo(end);
    tracer.visible = true;
    tracerLife = 1;
  }

  function shoot() {
    const now = clock();
    if (phase !== "play" || !drill?.ready(now)) return;
    aim();
    const seen = look();
    inspecting = null;
    sound.shot(gunId);
    buzz(AUTO[gunId] ? 20 : gunId === "sniper" ? 60 : 28);
    world.noise?.();
    eject(seen?.at);
    recoil = 1;
    lastShot = now;
    if (!reduced.matches) {
      gun.flash.visible = true;
      muzzle.intensity = 3;
    }
    const far = gunId === "sniper" && !seen && world.long?.(camera.getWorldPosition(new T.Vector3()), raycaster.ray.direction);
    if (seen?.prop) seen.prop.hit();
    else if (!far) {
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
        buzz(AUTO[gunId] ? 35 : 70);
        onHit();
        if (AUTO[gunId]) strike(outfit[gunId], seen!.at, 0.09);
        else {
          strike(outfit[gunId], new T.Vector3(x, y, z));
          sound.mark(outfit[gunId]);
        }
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
    if (turn.dragging) {
      turn.speed = (event.clientX - turn.x) * 0.011;
      turn.yaw += turn.speed;
      turn.pitch = clamp(turn.pitch + (event.clientY - turn.y) * 0.008, -0.7, 0.7);
      Object.assign(turn, { x: event.clientX, y: event.clientY });
      return wake();
    }
    if (phase !== "play") return;
    if (event.pointerType === "touch") return void point.set(...normalized(event));
    if (locked) {
      const turn = TURN * sensitivity * zoom();
      yaw = clamp(yaw - event.movementX * turn, -MAX.yaw, MAX.yaw);
      pitch = clamp(pitch - event.movementY * turn, -MAX.pitch, MAX.pitch);
    } else {
      const [x, y] = normalized(event);
      yaw = -x * FREE.yaw * zoom();
      pitch = y * FREE.pitch * zoom();
    }
  }

  function onDown(event: PointerEvent) {
    if (phase !== "play" && view === "arsenal") {
      turn.dragging = true;
      Object.assign(turn, { held: 1, speed: 0, x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (phase !== "play") return;
    if (event.button === 2 && gunId === "sniper" && !blade) {
      zoomTo(!scoped);
      return report();
    }
    if (event.button > 0) return;
    event.preventDefault();
    touching = event.pointerType === "touch";
    if (touching) {
      if (event.isPrimary === false) return;
      point.set(...normalized(event));
    } else {
      if (!locked) lock();
      onMove(event);
    }
    if (blade) return stab();
    firing = true;
    // A automática atira no próximo quadro, no ritmo dela: clicar rápido não acelera.
    if (AUTO[gunId]) nextShot = Math.max(nextShot, clock());
    else shoot();
  }

  const onUp = () => {
    firing = turn.dragging = false;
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

  function animateCasings(delta: number) {
    for (const casing of casings) {
      if (!casing.mesh.visible) continue;
      casing.life -= delta;
      casing.speed.y -= delta * 9;
      casing.mesh.position.addScaledVector(casing.speed, delta);
      casing.mesh.rotation.x += delta * 22;
      casing.mesh.rotation.z += delta * 15;
      casing.mesh.visible = casing.life > 0;
    }
    if (!tracer.visible) return;
    tracerLife -= delta * 18;
    tracer.material.opacity = Math.max(0, tracerLife) * 0.7;
    tracer.visible = tracerLife > 0;
  }

  /** Onde a arma fica no menu, e de que tamanho: o que couber no espaço que a interface deixa livre. */
  function shelfSpot() {
    const { show } = gun;
    const away = view === "cenarios" || view === "ajustes";
    const { clientWidth: width } = canvas;
    /** Largura visível na distância da arma, na medida da cena. */
    const across = 2 * Math.abs(sideBySide.matches ? show.z : STACKED.z) * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const fits = (part: number, most: number) => Math.min(most, (part * across) / (length * show.scale));
    if (!sideBySide.matches) return { x: 0, y: away ? -0.9 : view === "arsenal" ? 0.172 : 0.17, z: STACKED.z, zoom: fits(view === "arsenal" ? 0.7 : 0.86, view === "arsenal" ? 0.55 : 0.75) };
    if (view !== "arsenal") {
      const zoom = fits(0.46, 1);
      // À direita do texto, sem passar da borda.
      return { x: Math.min(show.x, across * 0.24), y: away ? -0.75 : show.y, z: show.z, zoom };
    }
    // As mesmas larguras dos painéis em `arsenal.tsx`.
    const [left, right] = width >= 1280 ? [336, 432] : width >= 1024 ? [304, 368] : [256, 288];
    const free = (width - left - right - 104) / width;
    return { x: ((left - right) / 2 / width) * across, y: show.y, z: show.z, zoom: fits(free * 0.94, 0.88) };
  }

  function placeGun(delta: number) {
    // Pausado, a arma só sai da mão para ser vista no arsenal.
    const goal = phase === "play" || (phase === "paused" && view === "jogar") ? 0 : 1;
    display = reduced.matches ? goal : display + (goal - display) * Math.min(1, delta * 9);
    if (goal === 1 && !reduced.matches) spin += delta * 0.35;
    const still = reduced.matches;
    draw = still ? 0 : Math.max(0, draw - delta * 3.2);
    const rise = draw ** 3;
    const follow = Math.min(1, delta * 12);
    sway.x += (clamp((yaw - before.x) * 1.4, -0.05, 0.05) - sway.x) * follow;
    sway.y += (clamp((pitch - before.y) * 1.4, -0.05, 0.05) - sway.y) * follow;
    before.set(yaw, pitch);
    const breath = still ? 0 : (1 - display) * 0.0022;
    const [swayX, swayY] = still ? [0, 0] : [sway.x * (1 - display), sway.y * (1 - display)];
    const kick = still ? 0 : recoil;
    if (inspecting !== null) {
      inspecting += delta;
      if (inspecting >= INSPECT_SECONDS) inspecting = null;
      // Com movimento reduzido, a arma só aparece de lado e volta.
      else posed = inspectPose(still ? 0.43 : inspecting / INSPECT_SECONDS, blade);
    }
    shown = still ? Number(inspecting !== null) : inspecting !== null ? 1 : Math.max(0, shown - delta * 9);
    const out = posed.out * shown * (1 - display);
    const turned = shown * (1 - display);
    const narrow = camera.aspect < 1;
    const { hold: hand, show, root, slide, travel } = gun;
    const spot = shelfSpot();
    const pull = still ? 1 : Math.min(1, delta * 8);
    let moved = 0;
    for (const axis of ["x", "y", "z", "zoom"] as const) {
      const step = (spot[axis] - shelf[axis]) * pull;
      shelf[axis] += step;
      moved += Math.abs(step);
    }
    if (view === "arsenal" && goal === 1) {
      if (!turn.dragging) {
        turn.yaw += turn.speed;
        turn.speed *= Math.exp(-delta * 3.5);
      }
    } else {
      // Desfaz a volta pelo caminho mais curto.
      turn.yaw = Math.atan2(Math.sin(turn.yaw), Math.cos(turn.yaw)) * (1 - pull);
      turn.pitch *= 1 - pull;
      turn.held *= 1 - pull;
      turn.speed = 0;
    }
    root.visible = !scoped;
    root.scale.setScalar(lerp(hand.scale, show.scale * shelf.zoom, display));
    root.position.set(
      lerp(narrow ? hand.x * 0.55 : hand.x, shelf.x, display) + swayX + Math.sin(seconds * 1.1) * breath,
      lerp(hand.y, shelf.y, display) - swayY - rise * 0.22 + Math.sin(seconds * 2.2) * breath,
      lerp(hand.z, shelf.z, display) + kick * 0.035,
    );
    root.rotation.set(turn.pitch * display + lerp(0.02, 0.06, display) + kick * (AUTO[gunId] ? 0.045 : 0.13) - swayY * 1.5 - rise * 0.9, swayX * 2 + lerp(0.05, -Math.PI / 2 + Math.sin(spin) * 0.5 * (1 - turn.held) + turn.yaw, display), swayX * 1.5);
    if (turned > 0) {
      // Comprida, a arma fica mais longe, para caber inteira de lado.
      root.position.lerp(middle.set(0, narrow ? 0.02 : -0.035, -0.36 - length * hand.scale * (narrow ? 1.5 : 0.42)), out);
      root.rotation.x += posed.pitch * turned;
      root.rotation.y += posed.yaw * turned;
      root.rotation.z += posed.roll * turned;
    }
    slide.position.x = -kick * travel;
    twirl = still ? 0 : Math.max(0, twirl - delta * 1.1);
    slash = still ? 0 : Math.max(0, slash - delta * 3.4);
    const { body, center, rest } = gun;
    // Interrompida no meio, a volta termina pelo lado mais perto.
    const around = inspecting !== null ? posed.spin : Math.atan2(Math.sin(posed.spin), Math.cos(posed.spin)) * shown;
    body.rotation.z = -around * (1 - display) - twirl ** 2 * Math.PI * 4;
    if (center) {
      const away = Math.max(display, out);
      body.position.set(0, -center[1] * away, center[0] * away);
    }
    if (rest) {
      const inHand = (1 - display) * (1 - out);
      const cut = Math.sin((1 - slash) * Math.PI) * inHand;
      root.rotation.x += rest.pitch * inHand;
      // Um golpe vem de cima, o outro de lado.
      root.rotation.y += rest.yaw * inHand - cut * (swing > 0 ? 0.2 : 0.55);
      root.rotation.z += cut * (swing > 0 ? 0 : 0.8);
      body.rotation.z += rest.tilt * inHand - cut * (swing > 0 ? 1.5 : 0.5);
      root.position.x -= cut * (swing > 0 ? 0.07 : 0.17);
      root.position.y += cut * 0.05;
      root.position.z -= cut * 0.12;
    }
    return Math.abs(display - goal) < 0.001 && shown === 0 && draw === 0 && twirl === 0 && moved < 0.0004;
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
    if (going) pace.measure(time - last);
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
      const slow = Math.min(1, delta * 2.5);
      const [side, up] = reduced.matches ? [0, 0] : view === "cenarios" ? [Math.sin(seconds * 0.28) * 0.3, 0.03] : [-pointer.x * 0.035, pointer.y * 0.02];
      pan.x += (side - pan.x) * slow;
      pan.y += (up - pan.y) * slow;
    }
    if (phase !== "paused") world.update?.(seconds, delta, phase === "play");
    if (phase === "play") play(delta);
    aim();
    const settled = placeGun(delta);
    animateShards(delta);
    animateCasings(delta);
    hits.update(delta, canvas.height);
    if (phase !== "play") develop();
    renderer.render(scene, camera);
    going = onScreen && (phase === "play" || ((phase !== "paused" || view !== "jogar") && !reduced.matches) || !settled);
    if (going || (onScreen && phase !== "play" && posing?.ready)) wake();
  }

  function wake() {
    if (!frameId && !disposed && ready) frameId = requestAnimationFrame(frame);
  }

  function fit() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    camera.aspect = width / height;
    // Em pé é celular: a abertura de lá é outra, e a sensibilidade não vale no toque.
    const wide = opening && camera.aspect >= 1 && (phase === "play" || phase === "paused") ? opening : field();
    camera.fov = scoped ? T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(wide / 2)) * SCOPE)) : wide;
    camera.updateProjectionMatrix();
    world.fit?.(edge());
  }

  // Fotos das armas para o arsenal: a mesma placa de vídeo, num canto do quadro que ninguém chega a ver.
  const photos = new Map<string, HTMLCanvasElement>();
  type Order = { id: HeldId; skin: SkinId; done(photo: HTMLCanvasElement): void };
  const wanted: Order[] = [];
  const studio: Partial<Record<HeldId, Gun>> = {};
  /** O pedido que está no estúdio, e se a placa já preparou os materiais dele. */
  let posing: { id: HeldId; skin: SkinId; ready: boolean } | null = null;
  const booth = new T.Scene();
  booth.background = new T.Color(PHOTO.color);
  const flashlight = new T.DirectionalLight(0xffffff, 2.2);
  flashlight.position.set(-1, 2, 3);
  booth.add(flashlight);
  const lens = new T.PerspectiveCamera(20, PHOTO.width / PHOTO.height, 0.01, 10);

  /** Pede a foto da arma com a skin. Uma vez tirada, fica guardada. Devolve como desistir. */
  function portrait(id: HeldId, skin: SkinId, done: Order["done"]) {
    const kept = photos.get(`${id} ${skin}`);
    if (kept) {
      done(kept);
      return () => {};
    }
    const order = { id, skin, done };
    wanted.push(order);
    wake();
    return () => {
      const at = wanted.indexOf(order);
      if (at >= 0) wanted.splice(at, 1);
    };
  }

  function pose() {
    const [next] = wanted;
    if (posing || !next) return;
    const { id, skin } = next;
    let model = studio[id];
    if (!model) {
      model = studio[id] = BUILD_GUN[id]("foto");
      // O clarão do tiro está apagado, mas contaria no enquadramento.
      model.flash.removeFromParent();
      model.root.rotation.set(0.12, -Math.PI / 2 + 0.32, 0);
      model.root.visible = false;
      booth.add(model.root);
    }
    model.setSkin(skin);
    const current = (posing = { id, skin, ready: false as boolean });
    void prepare(model.root, lens, booth).then(() => {
      current.ready = true;
      wake();
    });
  }

  /** Revela uma foto por quadro, logo antes da cena: de placa para placa, sem passar pelo processador. */
  function develop() {
    if (canvas.width < PHOTO.width || canvas.height < PHOTO.height) return;
    pose();
    if (!posing?.ready) return;
    const { id, skin } = posing;
    const name = `${id} ${skin}`;
    const model = studio[id]!;
    posing = null;
    model.root.visible = true;
    const box = new T.Box3().setFromObject(model.root);
    const size = box.getSize(new T.Vector3());
    const middle = box.getCenter(new T.Vector3());
    const half = Math.tan(T.MathUtils.degToRad(lens.fov / 2));
    const far = Math.max(size.y / 2 / half, size.x / 2 / half / lens.aspect) * 1.12 + size.z / 2;
    lens.near = far / 50;
    lens.far = far * 4;
    lens.position.set(middle.x, middle.y, middle.z + far);
    lens.updateProjectionMatrix();
    const ratio = renderer.getPixelRatio();
    const before = renderer.toneMappingExposure;
    renderer.toneMappingExposure = 1.05;
    renderer.setViewport(0, 0, PHOTO.width / ratio, PHOTO.height / ratio);
    renderer.render(booth, lens);
    const film = document.createElement("canvas");
    film.width = PHOTO.width;
    film.height = PHOTO.height;
    film.getContext("2d")?.drawImage(canvas, 0, canvas.height - PHOTO.height, PHOTO.width, PHOTO.height, 0, 0, PHOTO.width, PHOTO.height);
    renderer.toneMappingExposure = before;
    renderer.setViewport(0, 0, canvas.width / ratio, canvas.height / ratio);
    model.root.visible = false;
    photos.set(name, film);
    for (const order of wanted.filter((order) => order.id === id && order.skin === skin)) {
      wanted.splice(wanted.indexOf(order), 1);
      order.done(film);
    }
    pose();
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(pace.ratio());
    renderer.setSize(width, height, false);
    fit();
    // Mudar o tamanho apaga o canvas: sem desenhar aqui mesmo, a tela piscava preta.
    if (ready) renderer.render(scene, camera);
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
  window.addEventListener("pointermove", (event) => event.pointerType === "mouse" && pointer.set(...normalized(event)), { signal, passive: true });
  canvas.addEventListener("pointerdown", onDown, { signal });
  window.addEventListener("pointerup", onUp, { signal });
  window.addEventListener("pointercancel", onUp, { signal });
  canvas.addEventListener("contextmenu", (event) => phase === "play" && event.preventDefault(), { signal });
  document.addEventListener("pointerlockchange", onLock, { signal });
  document.addEventListener("keydown", onKey, { signal });
  // Trocou de aba, abriu o console ou clicou fora da sala.
  canvas.addEventListener("blur", pause, { signal });

  return {
    /** Pronto para aparecer. */
    ready: warm().then(stock),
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
      void warm();
      idle();
    },
    /** As outras armas que já estão prontas trocam só quando forem para a mão. */
    setOutfit(value: Outfit) {
      outfit = value;
      if (held) gun.setSkin(outfit[held]);
      wake();
    },
    /** Mostra no arsenal o acerto de uma skin, atrás da arma. */
    sample(id: SkinId) {
      if (phase === "play") return;
      hits.clear();
      const far = 3.4 / Math.abs(shelf.z);
      strike(id, camera.localToWorld(new T.Vector3(shelf.x * far, shelf.y * far, shelf.z * far)));
      sound.mark(id);
      wake();
    },
    setSound: sound.setEnabled,
    setVolume: sound.setVolume,
    setVibration(on: boolean) {
      vibration = on;
    },
    tick: sound.tick,
    /** Quem ganhou a faca pode sacar. */
    setKnife(value: boolean) {
      if (owned === value) return;
      owned = value;
      if (ready) setTimeout(stock, 250);
    },
    /** Qual aba está aberta, e se o arsenal mostra a faca no lugar da arma. */
    setView(value: View, knife = false) {
      view = value;
      exhibit = knife;
      wield();
      wake();
    },
    portrait,
    /** Vira a arma na mão para ver a skin. O tempo da rodada continua, e um tiro corta. */
    inspect() {
      if (phase !== "play") return;
      if (scoped) {
        zoomTo(false);
        report();
      }
      inspecting = 0;
      sound.tick();
    },
    /** Um número apertado durante a rodada. */
    press(key: string) {
      // A senha da bomba tem um 3: com ela armada, os números são dela.
      if (world.press?.(key)) return;
      if (key === "3") drawKnife(!blade);
      if (key === "1") drawKnife(false);
    },
    toggleKnife: () => drawKnife(!blade),
    setMusic: music.setEnabled,
    setSeason(value: Season | null) {
      if (value === season) return;
      season = value;
      rebuild();
    },
    setNight(value: boolean) {
      if (value === night) return;
      night = value;
      if (worldId === "blocos") rebuild();
    },
    /** Um segredo que não está no cenário, como um código no teclado. */
    reveal(event: "konami" | "trapaca") {
      sound.secret();
      onEvent(event);
    },
    setSensitivity(value: number, fov: number | null) {
      sensitivity = value;
      if (fov === opening) return;
      opening = fov;
      fit();
      wake();
    },
    /** Onde pôr o cursor solto para mirar no alvo ou num segredo visível, de -1 a 1. Só os testes usam. */
    cursor(what: "alvo" | "segredo" = "alvo", index = 0) {
      const at = new T.Vector3();
      if (what === "alvo") {
        if (!drill?.target.visible) return null;
        at.set(drill.target.x, drill.target.y, drill.target.z);
      } else {
        const prop = world.props.filter(({ object }) => object.visible)[index];
        if (!prop) return null;
        new T.Box3().setFromObject(prop.object).getCenter(at);
      }
      const x = -(Math.atan2(-at.x, -at.z) - kickYaw) / (FREE.yaw * zoom());
      const y = (Math.atan2(at.y - EYE, Math.hypot(at.x, at.z)) - kickPitch) / (FREE.pitch * zoom());
      return { x, y };
    },
    dispose() {
      if (phase === "play") capture(true);
      disposed = true;
      cancelAnimationFrame(frameId);
      release();
      events.abort();
      resize.disconnect();
      visibility.disconnect();
      music.dispose();
      sound.dispose();
      scene.environment?.dispose();
      for (const spare of [...Object.values(guns), ...Object.values(studio)]) {
        spare.dispose();
        disposeTree(spare.root);
      }
      disposeTree(scene);
      hits.dispose();
      renderer.dispose();
    },
  };
}
