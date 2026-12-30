import * as T from "three";
import { buildFall, buildHeavens, buildLightning, buildSea, dust, skyUniforms } from "./heavens";
import { planIsland, SIZE, type Block, type Kind, type Mark } from "./plan";
import { gloomOf, inkOn, sunAt } from "./sky";
import { dirt, grassSide, grassTop, TEXTURES } from "./textures";
import type { Air } from "./weather";
import { buildWorks, lampsOf } from "./works";

export type Tip = { day: number; x: number; y: number };
type Events = {
  /** O dia que o filme está mostrando. */
  day(day: number, playing: boolean): void;
  /** A hora do céu, a cada mudança, e a cor de texto que combina com ela. */
  hour(hour: number, ink: "light" | "dark"): void;
  tip(tip: Tip | null): void;
  lost(): void;
};
type Options = { counts: number[]; marks: Mark[]; /** Sem animação: tudo no lugar, e só redesenha quando algo muda. */ still(): boolean; /** Quanto os controles cobrem embaixo, em px. */ covered(): number; /** A hora de verdade, na medida do céu. */ now(): number; air: Air; on: Events };
export type Island = ReturnType<typeof mountIsland>;

/** Dia vazio passa rápido; dia cheio, devagar, para dar tempo de ver subir. Em milissegundos. */
const PACE = { empty: 17, full: 92 };
/** O bloco sai do mar, ou cai no lugar, neste tempo. */
const RISE = 0.55;
/** O giro do relógio até a hora escolhida, em segundos. */
const LAPSE = 2.8;
const LOWEST = 0.07;
/** Até onde dá para olhar para o céu e para o chão. */
const TILT = [-0.5, 1.4];
/** A mola da câmera: presa ao dedo, solta depois da jogada, ou levada por um botão. */
const SPRING = { held: { pull: 420, drag: 38 }, loose: { pull: 30, drag: 6.6 }, led: { pull: 7, drag: 5.3 } };
/** Quanto da velocidade da jogada vira distância, em segundos. */
const THROW = 0.34;

const easeOut = (part: number) => (part <= 0 ? 0 : part >= 1 ? 1 : 1 - (1 - part) ** 4);
const easeBoth = (part: number) => (part < 0.5 ? 4 * part ** 3 : 1 - (-2 * part + 2) ** 3 / 2);

export function mountIsland(host: HTMLElement, { counts, marks, still, covered, now, air: weather, on }: Options) {
  const last = counts.length - 1;
  const plan = planIsland(counts, marks);
  // A janela pode sair da página com o canvas: a cópia que termina a animação precisa do desenho.
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!context) throw new Error("Sem WebGL 2");
  const renderer = new T.WebGLRenderer({ canvas, context });
  // Conferir cada material obriga a página a esperar a placa de vídeo.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  // Sem placa de vídeo quem desenha é o processador: a ilha abre pronta e só se mexe a pedido.
  const named = context.getExtension("WEBGL_debug_renderer_info");
  const weak = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(context.getParameter(named?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER)));
  canvas.className = "block size-full";
  host.append(canvas);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(50, 1, 1, 2200);

  // ── Terreno ────────────────────────────────────────────────
  const flat = (map: T.Texture) => new T.MeshLambertMaterial({ map });
  const side = flat(grassSide());
  const kinds = Object.fromEntries(Object.entries(TEXTURES).map(([kind, draw]) => [kind, flat(draw())])) as Record<Kind, T.MeshLambertMaterial> & { grass: never };
  const materials: Record<Kind, T.Material | T.Material[]> = { ...kinds, grass: [side, side, flat(grassTop()), flat(dirt()), side, side] };
  // As texturas do jogo foram feitas para outra luz: aqui o verde e a terra pedem mais claridade.
  for (const [kind, light] of [["leaves", 1.5], ["dirt", 1.25], ["bark", 1.3], ["white", 1.12]] as const) kinds[kind].color.setScalar(light);
  for (const part of materials.grass as T.MeshLambertMaterial[]) part.color.setScalar(1.45);
  for (const kind of ["lamp", "window"] as const) {
    kinds[kind].emissive.set(0xffc873);
    kinds[kind].emissiveMap = kinds[kind].map;
  }

  const cube = new T.BoxGeometry(1, 1, 1);
  const meshes: T.InstancedMesh[] = [];
  const byDay: { mesh: T.InstancedMesh; at: number; block: Block }[][] = counts.map(() => []);
  for (const [kind, all] of Object.entries(Object.groupBy(plan.blocks, ({ kind }) => kind)) as [Kind, Block[]][]) {
    // Os que somem debaixo dos vizinhos ficam no fim da fila: com a ilha completa, a conta para antes deles.
    const blocks = all.toSorted((a, b) => Number(a.buried ?? false) - Number(b.buried ?? false));
    const mesh = new T.InstancedMesh(cube, materials[kind], blocks.length);
    mesh.userData.seen = blocks.filter(({ buried }) => !buried).length;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    // Medida uma vez: com os blocos ainda escondidos, a conta automática sairia errada.
    mesh.boundingSphere = new T.Sphere(new T.Vector3(), 90);
    mesh.userData.blocks = blocks;
    blocks.forEach((block, at) => byDay[block.day].push({ mesh, at, block }));
    meshes.push(mesh);
    scene.add(mesh);
  }
  const living = buildWorks(plan, materials);
  for (const { group } of living) scene.add(group);

  // ── Luzes ──────────────────────────────────────────────────
  const uniforms = skyUniforms();
  const heavens = buildHeavens(uniforms, new Date());
  const sea = buildSea(uniforms);
  const rain = buildFall(uniforms, false);
  const snow = buildFall(uniforms, true);
  const lightning = buildLightning(uniforms);
  const fog = new T.Fog(0xffffff, 300, 1000);
  scene.fog = fog;
  for (const one of new Set([...Object.values(materials)].flat())) if (one !== kinds.lamp && one !== kinds.window) dust(one as T.MeshLambertMaterial, uniforms);
  const above = new T.HemisphereLight();
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 220 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(heavens.group, sea.group, rain.mesh, snow.mesh, lightning.bolt, above, sun);

  const lamps = lampsOf(plan);
  const lit = new Float32Array(lamps.length);
  const halo = new T.Points(
    new T.BufferGeometry()
      .setAttribute("position", new T.BufferAttribute(new Float32Array(lamps.flatMap(({ x, y, z }) => [x, y, z])), 3))
      .setAttribute("tint", new T.BufferAttribute(new Float32Array(lamps.flatMap(({ color }) => new T.Color(color).toArray())), 3))
      .setAttribute("size", new T.BufferAttribute(new Float32Array(lamps.map(({ size }) => size)), 1))
      .setAttribute("lit", new T.BufferAttribute(lit, 1)),
    new T.ShaderMaterial({
      uniforms: { uTime: uniforms.uTime, uLamps: { value: 0 }, uScale: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 tint; attribute float size, lit; uniform float uTime, uLamps, uScale; varying vec4 vTint;
        void main() {
          vec4 spot = modelViewMatrix * vec4(position, 1.0);
          vTint = vec4(tint, lit * uLamps * (0.86 + 0.14 * sin(uTime * 7.0 + position.x * 3.0) * sin(uTime * 3.1 + position.z)));
          gl_PointSize = size * uScale / -spot.z;
          // Um passo à frente do bloco que acende, para o próprio bloco não cortar o brilho.
          spot.z += 1.2;
          gl_Position = projectionMatrix * spot;
        }
      `,
      fragmentShader: /* glsl */ `varying vec4 vTint; void main() { float glow = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(vTint.rgb, glow * glow * vTint.a * 0.8); }`,
    }),
  );
  halo.frustumCulled = false;
  scene.add(halo);
  const bulbs = lamps
    .map((lamp, at) => ({ ...lamp, at }))
    .filter(({ bulb }) => bulb && !weak)
    .map(({ x, y, z, color, at }) => {
      const light = new T.PointLight(color, 0, 17, 1.6);
      light.position.set(x, y, z);
      scene.add(light);
      return { light, at };
    });

  const frame = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(SIZE + 0.1, 0.5, SIZE + 0.1)), new T.LineBasicMaterial({ color: 0xffffff }));
  frame.visible = false;
  scene.add(frame);

  // ── O tempo do filme ───────────────────────────────────────
  const time = { day: last, playing: false, speed: 1 };
  let clock = 0;
  const born = new Float64Array(counts.length).fill(-1);
  const rising = new Set<number>();
  const grown = new Float32Array(counts.length);
  const at = new T.Matrix4();
  let dirty = true;
  let casting = true;

  const raise = (day: number, age: number) => {
    for (const { mesh, at: index, block } of byDay[day]) {
      const part = easeOut((age - block.wait) / RISE);
      const { x, y, z, w, h, d, wait } = block;
      // O chão sobe do mar; o que é construído em cima dele cai no lugar.
      at.makeScale(w * part, h * part, d * part).setPosition(x, wait < 0.45 ? y - (1 - part) * (y + 7) : y + (1 - part) * 5, z);
      mesh.setMatrixAt(index, at);
      mesh.instanceMatrix.needsUpdate = true;
    }
    grown[day] = easeOut((age - 0.75) / 0.5);
    dirty = casting = true;
  };
  const show = (day: number) => {
    for (let index = 0; index <= last; index++) {
      if (index <= day && born[index] < 0) {
        born[index] = clock;
        if (still()) raise(index, 9);
        else rising.add(index);
      } else if (index > day && born[index] >= 0) {
        born[index] = -1;
        rising.delete(index);
        raise(index, -1);
      }
    }
  };
  const tell = () => on.day(Math.floor(time.day), time.playing);
  const seek = (day: number) => {
    time.day = T.MathUtils.clamp(day, 0, last);
    show(Math.floor(time.day));
    dirty = true;
    tell();
  };

  // ── O relógio do céu ───────────────────────────────────────
  let wanted: number | null = null;
  let hour = now();
  let lapse: { from: number; span: number; age: number } | null = null;
  let painted = -1;
  const air = { ...weather };
  let heading = weather;
  let shifting = false;
  let fill = 1;
  const paint = () => {
    if (Math.abs(painted - hour) < 0.002 && !shifting) return;
    painted = hour;
    dirty = casting = true;
    const { sky, from } = heavens.paint(hour, air);
    above.color.set(sky.above);
    above.groundColor.set(sky.below);
    fill = above.intensity = sky.fill;
    // Chuva e neve também escondem o longe; a neblina esconde quase tudo.
    const haze = Math.min(1, air.fog + air.rain * 0.3 + air.snow * 0.35 + gloomOf(air) * 0.08);
    fog.color.set(sky.low);
    fog.near = T.MathUtils.lerp(260, 34, haze);
    fog.far = T.MathUtils.lerp(1000, 165, haze ** 0.6);
    rain.paint(air.rain, sky.low, sky.stars);
    snow.paint(air.snow, sky.low, sky.lamps);
    sun.color.set(sky.light);
    sun.intensity = sky.power;
    // A luz vem do lado certo, mas nunca tão rasteira que a ilha inteira fique na sombra.
    sun.position.set(from[0], Math.max(0.34, from[1] * 1.7), from[2]).normalize().multiplyScalar(110);
    sea.water.color.set(sky.sea);
    sea.bed.set(0x123f6b).multiply(new T.Color(sky.sea));
    for (const kind of ["lamp", "window"] as const) kinds[kind].emissiveIntensity = sky.lamps * 1.15;
    kinds.window.color.set(0x93b5c8).lerp(new T.Color(0xffffff), sky.lamps);
    halo.material.uniforms.uLamps.value = sky.lamps;
    on.hour(hour, inkOn(sky));
  };

  // ── Câmera ─────────────────────────────────────────────────
  const eye = { yaw: 0, pitch: 0.5, far: 1, x: 0, y: 4, z: 0 };
  const goal = { ...eye };
  /** A velocidade do giro, que a jogada herda. */
  const speed = { yaw: 0, pitch: 0 };
  let grip: keyof typeof SPRING = "led";
  /** O mouse parado em um canto inclina a cena um pouquinho para lá. */
  const lean = { x: 0, y: 0, tx: 0, ty: 0 };
  let spinning = !still() && !weak;
  let mark: number | null = null;
  /** Vira para o lado do sol ou da lua, um pouco fora do centro: o texto fica no outro canto. */
  const faceSky = (when: number) => {
    const body = sunAt(when)[1] > -0.03 ? sunAt(when) : sunAt((when + 12) % 24);
    const height = Math.asin(body[1]);
    // Alto demais para aparecer: o ângulo bonito da ilha vale mais.
    const aim = Math.atan2(-body[0], -body[2]) + (host.clientWidth > host.clientHeight ? 0.34 : 0.1);
    return { yaw: aim, pitch: T.MathUtils.clamp(0.2 - (height - 0.16) * 0.55, 0.1, 0.2) };
  };
  const nearest = (yaw: number) => yaw + Math.round((eye.yaw - yaw) / (Math.PI * 2)) * Math.PI * 2;
  const wide = () => {
    mark = null;
    Object.assign(goal, { x: 0, y: 4, z: 0, far: 1 });
  };
  const rest = () => {
    wide();
    grip = "led";
    const view = faceSky(wanted ?? hour);
    Object.assign(goal, { yaw: nearest(view.yaw), pitch: view.pitch });
  };

  let width = 0;
  let height = 0;
  let ratio = weak ? 0.6 : Math.min(devicePixelRatio, 1.75);
  const measure = () => {
    const [w, h] = [host.clientWidth, host.clientHeight];
    if (!w || !h) return;
    [width, height] = [w, h];
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // A ilha fica abaixo do meio do espaço livre, para sobrar céu.
    camera.setViewOffset(w, h, 0, h / 2 - (h - covered()) * 0.72, w, h);
    camera.updateProjectionMatrix();
    heavens.stars.material.uniforms.uRatio.value = ratio;
    halo.material.uniforms.uScale.value = (h * ratio) / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)));
    dirty = true;
    // Mudar o tamanho apaga o canvas: sem desenhar aqui mesmo, a tela piscava preta.
    if (drawn) {
      place();
      renderer.render(scene, camera);
    }
  };
  let drawn = false;
  const place = () => {
    const yaw = eye.yaw - lean.x * 0.1;
    const pitch = Math.min(TILT[1], eye.pitch + lean.y * 0.05);
    const tilt = Math.max(LOWEST, pitch);
    // Em tela estreita a ilha não cabe de lado: a câmera se afasta.
    const far = (camera.aspect > 1.1 ? 70 : 70 + (1.1 - Math.max(0.45, camera.aspect)) * 80) * eye.far;
    const flat = Math.cos(tilt) * far;
    camera.position.set(eye.x + Math.sin(yaw) * flat, eye.y + Math.sin(tilt) * far, eye.z + Math.cos(yaw) * flat);
    camera.lookAt(eye.x, eye.y, eye.z);
    // Abaixo daí a câmera bateria na água: em vez de descer, ela olha para cima.
    if (pitch < LOWEST) camera.rotateX(LOWEST - pitch);
    camera.updateMatrixWorld();
    heavens.group.position.copy(camera.position);
  };

  // ── Mouse e dedo ───────────────────────────────────────────
  const touches = new Map<number, { x: number; y: number }>();
  let grab: { x: number; y: number; yaw: number; pitch: number; moved: number; gap: number; far: number } | null = null;
  let look: { x: number; y: number } | null = null;
  let chosen: { day: number; pinned: boolean } | null = null;
  const gapOf = () => {
    const [a, b] = [...touches.values()];
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const hold = (x: number, y: number) => (grab = { x, y, yaw: eye.yaw, pitch: eye.pitch, moved: grab?.moved ?? 0, gap: gapOf(), far: goal.far });
  const zoom = (far: number) => {
    goal.far = T.MathUtils.clamp(far, 0.32, 1.5);
    dirty = true;
  };
  const point = (day: number | null, pinned = false) => {
    chosen = day === null ? null : { day, pinned };
    frame.visible = day !== null;
    dirty = true;
    if (day === null) return on.tip(null);
    const [x, z] = plan.cells[day];
    frame.position.set(x * SIZE, plan.tops[day] + 0.55, z * SIZE);
  };
  const onDown = (event: PointerEvent) => {
    if (event.button) return;
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    grab = null;
    hold(event.clientX, event.clientY);
    spinning = false;
    grip = "held";
    goal.yaw = eye.yaw;
    goal.pitch = eye.pitch;
  };
  const onLean = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || grab || !width) return;
    const box = host.getBoundingClientRect();
    lean.tx = T.MathUtils.clamp(((event.clientX - box.left) / box.width) * 2 - 1, -1, 1);
    lean.ty = T.MathUtils.clamp(((event.clientY - box.top) / box.height) * 2 - 1, -1, 1);
  };
  const onMove = (event: PointerEvent) => {
    if (!touches.has(event.pointerId)) {
      if (event.pointerType === "mouse") look = { x: event.clientX, y: event.clientY };
      return;
    }
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!grab) return;
    dirty = true;
    if (touches.size > 1) {
      grab.moved = 99;
      return zoom((grab.far * grab.gap) / Math.max(20, gapOf()));
    }
    const [dx, dy] = [event.clientX - grab.x, event.clientY - grab.y];
    grab.moved = Math.max(grab.moved, Math.hypot(dx, dy));
    goal.yaw = grab.yaw - dx * 0.006;
    const pitch = grab.pitch + dy * 0.004;
    const inside = T.MathUtils.clamp(pitch, TILT[0], TILT[1]);
    // Passou do limite: estica um pouco e, ao soltar, volta.
    goal.pitch = inside + (pitch - inside) * 0.25;
  };
  const onUp = (event: PointerEvent) => {
    if (!touches.delete(event.pointerId)) return;
    const left = [...touches.values()][0];
    if (left) return void hold(left.x, left.y);
    if (event.type === "pointerup" && grab && grab.moved < 6) look = { x: event.clientX, y: event.clientY };
    grab = null;
    grip = "loose";
    // A jogada continua sozinha: para mais longe quanto mais rápida, e assenta com mola.
    goal.yaw = eye.yaw + T.MathUtils.clamp(speed.yaw, -7, 7) * THROW;
    goal.pitch = T.MathUtils.clamp(eye.pitch + T.MathUtils.clamp(speed.pitch, -3, 3) * THROW * 0.6, TILT[0], TILT[1]);
    dirty = true;
  };
  const onLeave = () => {
    look = null;
    if (chosen && !chosen.pinned) point(null);
  };
  const onWheel = (event: WheelEvent) => {
    // Com Ctrl, quem aumenta é a página.
    if (event.ctrlKey) return;
    zoom(goal.far * Math.exp(T.MathUtils.clamp(event.deltaY, -120, 120) * 0.0016));
  };
  const onLost = (event: Event) => {
    event.preventDefault();
    on.lost();
  };
  window.addEventListener("pointermove", onLean, { passive: true });
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: true });
  canvas.addEventListener("webglcontextlost", onLost);

  const caster = new T.Raycaster();
  const pick = ({ x, y }: { x: number; y: number }) => {
    const box = canvas.getBoundingClientRect();
    caster.setFromCamera(new T.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), camera);
    const hit = caster.intersectObjects([...meshes, sea.surface], false)[0];
    if (!hit) return point(null);
    const day = hit.object === sea.surface ? plan.dayAt.get(`${Math.round(hit.point.x / SIZE)},${Math.round(hit.point.z / SIZE)}`) : (hit.object.userData.blocks as Block[])[hit.instanceId!].day;
    // Um dia que ainda não chegou no filme não conta nada.
    point(day === undefined || (day > time.day && counts[day]) ? null : day);
  };
  const spot = new T.Vector3();
  const pinTip = () => {
    if (!chosen) return;
    const [x, z] = plan.cells[chosen.day];
    spot.set(x * SIZE, plan.tops[chosen.day] + 1.5, z * SIZE).project(camera);
    on.tip({ day: chosen.day, x: ((spot.x + 1) / 2) * width, y: ((1 - spot.y) / 2) * height });
  };

  // ── Quadro a quadro ────────────────────────────────────────
  let request = 0;
  let before = performance.now();
  let slow = 0;
  /** De quantos em quantos quadros a sombra é refeita. */
  let shade = weak ? 24 : 4;
  let tired = weak;
  let frames = 0;
  const tick = (stamp: number) => {
    request = requestAnimationFrame(tick);
    const gap = stamp - before;
    before = stamp;
    // Fechando: a última imagem basta, e a animação da tela fica com a máquina só para ela.
    if (!width || host.closest("[data-closing]")) return;
    const delta = Math.min(0.25, gap / 1000);
    const calm = still();
    clock += delta;
    frames++;

    // Máquina que não acompanha ganha menos pontos e sombra mais espaçada, e não menos quadros.
    slow = gap > 30 && gap < 3000 ? slow + Math.min(20, gap / 30) : Math.max(0, slow - 2);
    if (slow > 45 && !calm && !tired) {
      slow = 0;
      if (ratio > 0.5) {
        ratio = Math.max(0.5, ratio * 0.72);
        shade = Math.min(24, shade * 2);
        measure();
      } else tired = true;
    }
    // Nem assim: o filme continua, mas depois dele a cena para, e só se mexe quando alguém mexer.
    const resting = calm || (tired && !time.playing && !rising.size && !lapse && !shifting && Math.abs(goal.yaw - eye.yaw) < 0.01);

    if (time.playing) {
      const then = Math.floor(time.day);
      const pace = counts[then] ? PACE.full : PACE.empty;
      time.day = Math.min(last, time.day + (delta * 1000 * time.speed) / pace);
      if (time.day >= last) time.playing = false;
      if (Math.floor(time.day) !== then || !time.playing) {
        show(Math.floor(time.day));
        tell();
      }
      if (!time.playing && mark === null && grip === "led") rest();
    }
    for (const day of rising) {
      const age = calm ? 9 : clock - born[day];
      raise(day, age);
      if (age > 2.4) rising.delete(day);
    }

    const whole = !rising.size && time.day >= last;
    for (const mesh of meshes) mesh.count = whole ? mesh.userData.seen : mesh.userData.blocks.length;

    if (lapse) {
      lapse.age += delta / LAPSE;
      hour = (lapse.from + lapse.span * easeBoth(Math.min(1, calm ? 1 : lapse.age)) + 24) % 24;
      if (calm || lapse.age >= 1) lapse = null;
    } else hour = wanted ?? now();
    shifting = false;
    for (const part of Object.keys(air) as (keyof Air)[]) {
      const gap = heading[part] - air[part];
      if (!gap) continue;
      shifting = true;
      air[part] = calm || Math.abs(gap) < 0.002 ? heading[part] : air[part] + gap * (1 - Math.exp(-delta * 1.9));
    }
    paint();

    const pull = calm ? 1 : 1 - Math.exp(-delta * 3.2);
    const stood = eye.yaw + eye.pitch * 7 + eye.far * 13 + eye.x * 17 + eye.y * 19 + eye.z * 23 + lean.x * 3 + lean.y * 5;
    if (spinning && !calm && !tired && !grab) goal.yaw += delta * 0.045;
    for (const axis of ["x", "y", "z", "far"] as const) eye[axis] += (goal[axis] - eye[axis]) * pull;
    for (const axis of ["yaw", "pitch"] as const) {
      if (calm) {
        eye[axis] = goal[axis];
        speed[axis] = 0;
        continue;
      }
      const { pull: force, drag } = SPRING[grip];
      // Passos curtos: a mola fica igual em 60 e em 144 Hz.
      for (let left = delta; left > 0; left -= 0.004) {
        const slice = Math.min(left, 0.004);
        speed[axis] += (force * (goal[axis] - eye[axis]) - drag * speed[axis]) * slice;
        eye[axis] += speed[axis] * slice;
      }
    }
    if (!calm && !tired) {
      const soft = 1 - Math.exp(-delta * 3);
      lean.x += (lean.tx - lean.x) * soft;
      lean.y += (lean.ty - lean.y) * soft;
    }
    const after = eye.yaw + eye.pitch * 7 + eye.far * 13 + eye.x * 17 + eye.y * 19 + eye.z * 23 + lean.x * 3 + lean.y * 5;
    if (Math.abs(stood - after) > (tired ? 0.004 : 1e-5)) dirty = true;

    if (resting && !dirty && !look) return;
    const glow = halo.material.uniforms.uLamps.value;
    if (!calm) {
      heavens.update(clock, delta, air);
      rain.update(delta, air.wind);
      snow.update(delta, air.wind);
      // Quem pediu menos movimento não leva clarão na cara.
      if (!tired) above.intensity = fill + lightning.update(clock, air.storm, eye.yaw) * 2.4;
    }
    for (const { day, group, update } of living) {
      const up = grown[day];
      group.visible = up > 0 || group.position.lengthSq() === 0;
      if (group.position.lengthSq()) group.scale.setScalar(Math.max(0.001, up));
      update(calm ? 1 : clock, calm ? 0 : delta, up, glow, air.wind);
    }
    lamps.forEach(({ day }, index) => (lit[index] = grown[day]));
    halo.geometry.attributes.lit.needsUpdate = true;
    for (const { light, at } of bulbs) light.intensity = lit[at] * glow * 34;

    place();
    if (look) {
      pick(look);
      look = null;
    }
    pinTip();
    // Pás, barco e ovelhas mudam a sombra, mas não precisam de sessenta por segundo.
    renderer.shadowMap.needsUpdate = (casting && (resting || shade < 9)) || (!resting && frames % shade === 0);
    if (renderer.shadowMap.needsUpdate) casting = false;
    dirty = false;
    renderer.render(scene, camera);
    drawn = true;
    // Espera o quadro ficar pronto: sem placa de vídeo a fila cresce e a página inteira trava.
    if (weak) context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, drop);
  };
  const drop = new Uint8Array(4);

  const observer = new ResizeObserver(measure);
  observer.observe(host);
  measure();
  for (let day = 0; day <= last; day++) if (counts[day]) raise(day, -1);
  const first = faceSky(hour);
  if (still() || weak) {
    show(last);
    for (const day of rising) raise(day, 9);
    rising.clear();
    Object.assign(eye, first);
    Object.assign(goal, first);
  } else {
    // Vista de cima enquanto a ilha nasce; no fim a câmera desce até a linha do horizonte.
    Object.assign(eye, { yaw: first.yaw + 0.55, pitch: 0.42, far: 1.12 });
    Object.assign(goal, { yaw: eye.yaw, pitch: 0.42 });
    time.day = 0;
    time.playing = true;
    show(0);
  }
  tell();
  paint();
  request = requestAnimationFrame(tick);

  return {
    canvas,
    play() {
      if (time.day >= last) {
        seek(0);
        wide();
        goal.pitch = 0.42;
        grip = "led";
        spinning = !tired;
      }
      point(null);
      time.playing = true;
      tell();
    },
    pause() {
      time.playing = false;
      tell();
    },
    seek(day: number) {
      time.playing = false;
      seek(day);
      point(day, true);
    },
    pace(value: number) {
      time.speed = value;
    },
    /** Leva a câmera até uma construção; sem nada, volta a mostrar a ilha inteira. */
    visit(day: number | null) {
      const site = plan.sites.find((one) => one.day === day);
      if (!site) {
        spinning = !still();
        point(null);
        return rest();
      }
      if (time.day < site.day) {
        time.playing = false;
        seek(site.day);
      }
      mark = site.day;
      spinning = false;
      grip = "led";
      point(null);
      Object.assign(goal, { x: site.x, y: site.y + 4, z: site.z, far: 0.38, pitch: 0.26, yaw: nearest((site.turn * Math.PI) / 2 + 0.55) });
      dirty = true;
    },
    /** `null` é a hora de verdade. O relógio corre até lá, sempre para a frente. */
    setHour(next: number | null) {
      wanted = next;
      const target = next ?? now();
      const ahead = (target - hour + 24) % 24;
      // Uns minutos para trás são uns minutos para trás, e não um dia inteiro.
      lapse = { from: hour, span: ahead > 23 ? ahead - 24 : ahead, age: 0 };
      if (mark === null) {
        grip = "led";
        const view = faceSky(target);
        Object.assign(goal, { yaw: nearest(view.yaw), pitch: time.playing ? goal.pitch : view.pitch });
        spinning = !still();
      }
    },
    /** O tempo muda aos poucos, como o de verdade. */
    setAir(next: Air) {
      heading = next;
    },
    dispose() {
      cancelAnimationFrame(request);
      window.removeEventListener("pointermove", onLean);
      observer.disconnect();
      scene.traverse((object) => {
        if (!(object instanceof T.Mesh || object instanceof T.Points || object instanceof T.LineSegments)) return;
        object.geometry.dispose();
        for (const material of [object.material].flat()) {
          for (const value of Object.values(material)) if (value instanceof T.Texture) value.dispose();
          material.dispose();
        }
        if (object instanceof T.InstancedMesh) object.dispose();
      });
      sun.shadow.map?.dispose();
      renderer.dispose();
      // O navegador só aceita algumas cenas abertas por vez: devolve esta na hora.
      canvas.removeEventListener("webglcontextlost", onLost);
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
