import * as T from "three";
import { bare, createLoop, grain, onSize } from "../loop";
import { REST, within, type Eye } from "./eye";

/** Do papel da frente ao do fundo. O último é a luz de trás. */
type Paper = { sheets: readonly string[]; back: string; disc: string; ink: string; words: string; bird: string; glow: string; sun: string; shade: string; light: number; fill: number };
const PAPERS = {
  light: { sheets: ["#f26b4e", "#f58a5f", "#f8a873", "#fbc48c", "#fddcab", "#fff0cf"], back: "#fffaf0", disc: "#f2503b", ink: "#8c2f1f", words: "#c23a20", bird: "#ffffff", glow: "#fff0c4", sun: "#fff3e6", shade: "#ffb39a", light: 1.7, fill: 2.3 },
  /** Depois da primeira escrita encontrada, a tarde cai; depois da segunda, amanhece. */
  sunset: { sheets: ["#5b1f4f", "#8a2b56", "#b93f55", "#dd6250", "#f08a4f", "#fbb860"], back: "#ffe08a", disc: "#fff0b8", ink: "#4a1238", words: "#9c2f3f", bird: "#fff2dc", glow: "#ffd27a", sun: "#ffd9b8", shade: "#a0427a", light: 1.7, fill: 1.9 },
  dawn: { sheets: ["#1f5f73", "#2f7f8c", "#54a3a3", "#86c2b4", "#b9ddc6", "#e2f1d8"], back: "#fffbe2", disc: "#ffb86b", ink: "#0f3f4d", words: "#2b7a80", bird: "#ffffff", glow: "#fff3c4", sun: "#fdf6e6", shade: "#7fc4c0", light: 1.7, fill: 2.1 },
  dark: { sheets: ["#141a3c", "#1f2558", "#34307a", "#56409a", "#8a55b0", "#c873b4"], back: "#ffb98a", disc: "#fff2c9", ink: "#fff2c9", words: "#56307a", bird: "#fff6e2", glow: "#ff9d6e", sun: "#cfd4ff", shade: "#5a55b8", light: 1.8, fill: 1.7 },
} satisfies Record<string, Paper>;
export type Hour = keyof typeof PAPERS;
export type Tone = "light" | "dark";
const HOURS: Record<Tone, Hour[]> = { light: ["light", "sunset", "dark", "dawn"], dark: ["dark", "dawn", "light", "sunset"] };
/** Quanto a luz leva para virar outra, em segundos, e quanto a escrita precisa ficar à vista. */
const TURN = 2.2;
const SEEN = 0.55;

/** A cada folha, o quanto mais fundo. A tela é o zero. */
const DEPTHS = [-0.16, -0.75, -1.45, -2.25, -3.15, -4.2];
const FAR = -8;
const THICK = 0.035;

/** Sorteio com semente: o cenário é sempre o mesmo. */
function dice(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** Uma folha maior que a tela com um buraco de borda ondulada no meio. */
function sheetShape(halfWidth: number, halfHeight: number, lift: number, at: number) {
  const roll = dice(97 + at * 31);
  const waves = Array.from({ length: 5 }, (_, wave) => ({ turns: wave + 2, size: (0.055 + roll() * 0.05) / (1 + wave * 0.42), start: roll() * 7 }));
  const reach = 9;
  const shape = new T.Shape([new T.Vector2(-reach, -reach), new T.Vector2(reach, -reach), new T.Vector2(reach, reach), new T.Vector2(-reach, reach)]);
  const points = Array.from({ length: 150 }, (_, step) => {
    const angle = (step / 150) * Math.PI * 2;
    const wobble = 1 + waves.reduce((sum, { turns, size, start }) => sum + Math.sin(angle * turns + start) * size, 0);
    // Entre elipse e retângulo: aproveita os cantos da tela.
    const round = (value: number) => Math.sign(value) * Math.abs(value) ** 0.72;
    return new T.Vector2(round(Math.cos(angle)) * halfWidth * wobble, round(Math.sin(angle)) * halfHeight * wobble - halfHeight * 0.05 + lift);
  });
  shape.holes.push(new T.Path(points));
  return { shape, points };
}

function pine(tall: number) {
  const shape = new T.Shape();
  const wide = tall * 0.3;
  shape.moveTo(-tall * 0.035, -0.3);
  shape.lineTo(-tall * 0.035, tall * 0.16);
  for (let level = 0; level < 3; level++) {
    const base = tall * (0.14 + level * 0.25);
    shape.lineTo(-wide * (1 - level * 0.26), base);
    shape.lineTo(-wide * (0.42 - level * 0.13), base + tall * 0.25);
  }
  shape.lineTo(0, tall);
  for (let level = 2; level >= 0; level--) {
    const base = tall * (0.14 + level * 0.25);
    shape.lineTo(wide * (0.42 - level * 0.13), base + tall * 0.25);
    shape.lineTo(wide * (1 - level * 0.26), base);
  }
  shape.lineTo(tall * 0.035, tall * 0.16);
  shape.lineTo(tall * 0.035, -0.3);
  return shape;
}

function cloud(wide: number) {
  const shape = new T.Shape();
  const unit = wide / 6;
  shape.moveTo(-3 * unit, 0);
  shape.absarc(-2.1 * unit, 0, 0.9 * unit, Math.PI, Math.PI * 0.42, true);
  shape.absarc(-0.5 * unit, 0.62 * unit, 1.35 * unit, Math.PI * 0.86, Math.PI * 0.2, true);
  shape.absarc(1.6 * unit, 0.2 * unit, 1.05 * unit, Math.PI * 0.72, 0, true);
  shape.lineTo(2.65 * unit, 0);
  return shape;
}

function house(size: number) {
  const shape = new T.Shape([
    [-0.5, -0.3],
    [0.5, -0.3],
    [0.5, 0.55],
    [0.62, 0.55],
    [0.3, 0.86],
    [0.3, 1.16],
    [0.14, 1.16],
    [0.14, 1.02],
    [0, 1.16],
    [-0.62, 0.55],
    [-0.5, 0.55],
  ].map(([x, y]) => new T.Vector2(x * size, y * size)));
  shape.holes.push(new T.Path([[-0.16, 0.18], [0.16, 0.18], [0.16, 0.5], [-0.16, 0.5]].map(([x, y]) => new T.Vector2(x * size, y * size))));
  return shape;
}

/** Um pássaro de papel dobrado. As asas são separadas, para bater. */
function buildBird(material: T.Material) {
  const fold = (...corners: number[]) => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(corners, 3));
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, material);
    mesh.castShadow = true;
    return mesh;
  };
  const bird = new T.Group();
  // Corpo em quilha, com a cauda aberta em duas. O pássaro voa para +x.
  bird.add(fold(0.3, 0.04, 0, 0, 0.02, 0.055, 0, -0.06, 0, 0.3, 0.04, 0, 0, -0.06, 0, 0, 0.02, -0.055, -0.2, 0.02, 0, 0, -0.06, 0, 0, 0.02, 0.055, -0.2, 0.02, 0, 0, 0.02, -0.055, 0, -0.06, 0, -0.16, 0.02, 0, -0.33, 0.05, 0.09, -0.24, 0.02, 0, -0.16, 0.02, 0, -0.24, 0.02, 0, -0.33, 0.05, -0.09));
  const wings = [1, -1].map((side) => {
    const wing = fold(0.13, 0, side * 0.02, -0.04, 0.025, side * 0.24, -0.15, 0, side * 0.02, 0.13, 0, side * 0.02, 0.07, 0.02, side * 0.23, -0.04, 0.025, side * 0.24, 0.07, 0.02, side * 0.23, -0.16, -0.01, side * 0.46, -0.04, 0.025, side * 0.24);
    wing.position.y = 0.02;
    bird.add(wing);
    return wing;
  });
  return { bird, flap: (angle: number) => wings.forEach((wing, at) => (wing.rotation.x = at ? angle : -angle)) };
}

type Options = {
  tone: Tone;
  /** Sem balanço nem voo: só o olhar da pessoa mexe a cena. */
  still: boolean;
  /** Escrita no fundo, só à vista de quem se inclina. */
  secret: { texts: string[]; font: string };
  /** Achou a escrita: a hora do dia muda. */
  onFound?(hour: Hour): void;
  /** O olhar andou mais um passo. */
  onStep?(): void;
  /** Onde está o olho agora, ou vazio para a cena passear sozinha. */
  eye(): Eye | null;
  onReady?(): void;
};

export function mountWindow(host: HTMLElement, { tone, still, secret, eye: readEye, onReady, onFound, onStep }: Options) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: !bare(), powerPreference: "high-performance" });
  if (!context) throw new Error("webgl");
  const renderer = new T.WebGLRenderer({ canvas, context });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  host.append(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera();
  camera.matrixAutoUpdate = true;
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.01;
  const fill = new T.HemisphereLight();
  const glow = new T.PointLight("#fff", 0, 6, 1.4);
  scene.add(sun, sun.target, fill, glow);

  let paper: Paper = PAPERS[tone];
  let start = tone;
  let hour = 0;
  let turning = 1;
  const sheets = DEPTHS.map(() => new T.MeshLambertMaterial());
  const birdPaper = new T.MeshLambertMaterial({ side: T.DoubleSide, flatShading: true });
  const discPaper = new T.MeshLambertMaterial();
  const starPaper = new T.MeshLambertMaterial();
  const thread = new T.LineBasicMaterial({ transparent: true, opacity: 0.5 });
  const back = new T.MeshBasicMaterial();
  const lamp = new T.MeshBasicMaterial();
  const words = document.createElement("canvas");
  const wordsTexture = new T.CanvasTexture(words);
  wordsTexture.colorSpace = T.SRGBColorSpace;
  const wordsPaper = new T.MeshBasicMaterial({ map: wordsTexture, transparent: true });

  const write = () => {
    const context = words.getContext("2d")!;
    words.width = 1024;
    words.height = 256;
    context.font = `italic 500 150px ${secret.font}`;
    context.fillStyle = paper.words;
    context.textBaseline = "middle";
    const text = secret.texts[hour % secret.texts.length];
    context.textAlign = hour % 2 ? "right" : "left";
    context.fillText(text, hour % 2 ? 1016 : 8, 128);
    wordsTexture.needsUpdate = true;
  };
  const mixed = new T.Color();
  /** Leva cada papel para a cor nova; com `part` 1, chega de uma vez. */
  const dye = (part: number) => {
    const to = (from: T.Color, hex: string, times = 1) => from.lerp(mixed.set(hex).multiplyScalar(times), part);
    sheets.forEach((material, at) => {
      to(material.color, paper.sheets[at]);
      // Lá no fundo a folha é fina e deixa passar um pouco da luz de trás.
      to(material.emissive, paper.sheets[at], 0.12 + at * 0.05);
    });
    to(birdPaper.color, paper.bird);
    to(birdPaper.emissive, paper.bird, 0.3);
    to(discPaper.color, paper.disc);
    to(discPaper.emissive, paper.disc, 0.62);
    to(starPaper.color, paper.bird);
    to(starPaper.emissive, paper.bird, 0.5);
    to(thread.color, paper.ink);
    to(back.color, paper.back);
    to(lamp.color, paper.glow);
    to(sky, paper.sheets[0]);
    to(sun.color, paper.sun);
    to(fill.color, paper.sun);
    to(fill.groundColor, paper.shade);
    to(glow.color, paper.glow);
    sun.intensity += (paper.light - sun.intensity) * part;
    fill.intensity += (paper.fill - fill.intensity) * part;
  };
  const sky = new T.Color();
  scene.background = sky;
  glow.intensity = 9;
  const paint = (next: Tone) => {
    if (next !== start) hour = 0;
    start = next;
    paper = PAPERS[HOURS[start][hour % 4]];
    dye(1);
    write();
  };

  const birds = Array.from({ length: 6 }, (_, at) => ({ ...buildBird(birdPaper), at }));
  scene.add(...birds.map(({ bird }) => bird));

  const note = new T.Mesh(new T.PlaneGeometry(1.24, 0.31), wordsPaper);
  let seen = 0;
  let walked = 0;
  let stood = { x: 0, y: 0 };
  let set = new T.Group();
  let swinging: { pivot: T.Group; phase: number; reach: number }[] = [];
  let aspect = 1;

  /** Recorta o cenário para o formato da tela. */
  const build = () => {
    scene.remove(set);
    set.remove(note);
    set.traverse((node) => (node as T.Mesh).geometry?.dispose());
    set = new T.Group();
    swinging = [];
    const roll = dice(4242);
    const cut = (shape: T.Shape, material: T.Material, z: number, thick = THICK) => {
      const mesh = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 24 }), material);
      mesh.position.z = z;
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };
    /** Pendurado em um fio que vem de cima do palco. */
    const hang = (mesh: T.Mesh, x: number, y: number, z: number, top: number) => {
      const pivot = new T.Group();
      pivot.position.set(x, 4, z);
      mesh.position.set(0, y - 4, 0);
      pivot.add(mesh, new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, y - 4 + top, 0)]), thread));
      set.add(pivot);
      swinging.push({ pivot, phase: roll() * 6, reach: 0.012 + roll() * 0.012 });
    };
    // Em pé, o cenário é estreito: árvores e nuvens encolhem junto.
    const size = Math.min(1, 0.55 + aspect * 0.3);

    // E o rodapé com os botões cobre mais da tela: o palco sobe.
    const lift = aspect < 0.8 ? 0.3 : 0;
    const tall = 1 - lift;
    const rise = (y: number) => lift + y * tall;

    DEPTHS.forEach((z, at) => {
      const { shape, points } = sheetShape(aspect * (0.93 + at * 0.03), (0.93 + at * 0.02) * tall, lift, at);
      set.add(cut(shape, sheets[at], z));
      if (at === 0) return;
      // As árvores nascem na borda de baixo do recorte.
      const ground = points.filter((point) => point.y < rise(-0.42) && Math.abs(point.x) < aspect * 1.02);
      const count = Math.round((at === 5 ? 9 : 3 + at) * Math.min(1.3, 0.5 + aspect * 0.42));
      for (let tree = 0; tree < count; tree++) {
        const base = ground[Math.floor(roll() * ground.length)];
        // O meio fica livre para a lua e para a casa.
        if (!base || (at > 2 && Math.abs(base.x) < 0.4)) continue;
        const mesh = cut(pine((0.26 + roll() * 0.34) * size * (1.12 - at * 0.05)), sheets[at], z);
        mesh.position.x = base.x;
        mesh.position.y = base.y - 0.02;
        mesh.rotation.z = (roll() - 0.5) * 0.06;
        set.add(mesh);
      }
    });

    const home = cut(house(0.36 * size), sheets[3], DEPTHS[3]);
    home.position.set(aspect * 0.3, rise(-0.86), DEPTHS[3]);
    const window = new T.Mesh(new T.PlaneGeometry(0.16 * size, 0.16 * size), lamp);
    window.position.set(aspect * 0.3, rise(-0.86) + 0.34 * 0.36 * size, DEPTHS[3] - 0.01);
    set.add(home, window);

    const disc = new T.Shape();
    disc.absarc(0, 0, 0.42 * size, 0, Math.PI * 2);
    hang(cut(disc, discPaper, 0), -aspect * 0.16, rise(0.3), -3.6, 0.42 * size);
    for (const [x, y, z, wide, at] of [[-0.55, 0.42, -1.1, 0.62, 2], [0.5, 0.5, -1.85, 0.7, 3], [0.18, 0.62, -2.7, 0.5, 4], [-0.62, 0.05, -2.9, 0.44, 4]] as const) hang(cut(cloud(wide * size), sheets[at], 0), x * aspect, rise(y), z, 0.2 * size);
    const star = new T.Shape(Array.from({ length: 10 }, (_, point) => new T.Vector2(Math.cos((point / 5) * Math.PI + Math.PI / 2), Math.sin((point / 5) * Math.PI + Math.PI / 2)).multiplyScalar((point % 2 ? 0.024 : 0.055) * size)));
    for (let one = 0; one < 9; one++) hang(cut(star, starPaper, 0, 0.012), (roll() - 0.5) * aspect * 1.7, rise(0.22 + roll() * 0.62), -0.5 - roll() * 3.4, 0.05 * size);

    const wall = new T.Mesh(new T.PlaneGeometry(40, 40), back);
    wall.position.z = FAR;
    // Encoberto de frente, à vista de quem olha bem da esquerda.
    note.position.set((aspect * 1.54 + 0.68) * (hour % 2 ? -1 : 1), rise(0.1), FAR + 0.02);
    set.add(wall, note);
    glow.position.set(0, 0, DEPTHS[5] - 0.7);
    scene.add(set);
  };

  let level = 0;
  let width = 1;
  let height = 1;
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, [2, 1.5, 1, 0.75][level]) * grain());
    renderer.setSize(width, height);
  };

  const now: Eye = { ...REST, z: 26 };
  let time = 0;
  /** A cena é desenhada como se vista de verdade pela moldura: o olho anda, e a tela fica no lugar. */
  const look = () => {
    const near = 0.6;
    const scale = near / now.z;
    camera.position.set(now.x, now.y, now.z);
    camera.projectionMatrix.makePerspective((-aspect - now.x) * scale, (aspect - now.x) * scale, (1 - now.y) * scale, (-1 - now.y) * scale, near, 60);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  };

  const fly = () => {
    birds.forEach(({ bird, flap, at }) => {
      const turn = time * 0.24 + at * 0.33 + 1.1;
      const wide = Math.min(1.5, aspect) * (0.72 + (at % 3) * 0.12);
      const place = (angle: number) => new T.Vector3(Math.cos(angle) * wide, (aspect < 0.8 ? 0.4 : 0.16) + Math.sin(angle * 2 + at) * 0.2 + at * 0.05, -1.3 + Math.sin(angle) * 2.5);
      const here = place(turn);
      const ahead = place(turn + 0.05);
      bird.position.copy(here);
      bird.rotation.set(0, Math.atan2(-(ahead.z - here.z), ahead.x - here.x), (ahead.y - here.y) * 6);
      flap(still ? 0.35 : Math.sin(time * 9 + at * 2) * 0.62 + 0.12);
      bird.scale.setScalar(0.78);
    });
  };

  const stopSizing = onSize(host, (nextWidth, nextHeight) => {
    width = nextWidth;
    height = nextHeight;
    resize();
    if (Math.abs(aspect - width / height) > 0.01 || !set.children.length) {
      aspect = width / height;
      const reach = Math.max(2.4, aspect + 0.9);
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: 2.6, bottom: -2.6, near: 0.5, far: 16 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.position.set(-2.2, 3.6, 5.6);
      sun.target.position.set(0, 0, -2.4);
      build();
    }
  });
  paint(tone);
  if (still) Object.assign(now, REST);

  let first = true;
  const loop = createLoop({
    levels: 4,
    onLevel(next) {
      level = next;
      if (level === 2) {
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      resize();
    },
    step(seconds) {
      if (!still) time += seconds;
      const wanted = readEye();
      // Abre como um cartaz chapado; em seguida a profundidade aparece e a cena dá uma espiada para os lados.
      const roam = still ? REST : { x: Math.sin(time * 0.55) * Math.min(1.9, 0.7 + aspect * 0.8) * Math.min(1, time / 2.4), y: Math.sin(time * 0.37) * 0.5, z: REST.z };
      const target = wanted ? within(wanted) : roam;
      const pull = 1 - Math.exp(-seconds * (wanted ? 14 : 2.6));
      now.x += (target.x - now.x) * pull;
      now.y += (target.y - now.y) * pull;
      now.z += (target.z - now.z) * Math.min(pull, 1 - Math.exp(-seconds * 4));
      if (wanted) {
        walked += Math.hypot(now.x - stood.x, now.y - stood.y);
        if (walked > 0.42) {
          walked = 0;
          onStep?.();
        }
        // A escrita só conta como achada inteira, dentro da moldura, por um instante.
        const across = now.x + (note.position.x - now.x) * (now.z / (now.z - FAR));
        seen = Math.abs(across) < aspect * 0.62 ? seen + seconds : 0;
        if (seen > SEEN && turning >= 1) {
          seen = turning = 0;
          const next = HOURS[start][(hour + 1) % 4];
          paper = PAPERS[next];
          onFound?.(next);
        }
      }
      stood = { x: now.x, y: now.y };
      if (turning < 1) {
        turning = Math.min(1, turning + seconds / TURN);
        dye(still ? 1 : 1 - Math.exp(-seconds * 2.4));
        if (turning === 1) {
          // A próxima escrita vai para o outro lado.
          hour++;
          note.position.x *= -1;
          dye(1);
          write();
        }
      }
      swinging.forEach(({ pivot, phase, reach }) => (pivot.rotation.z = still ? 0 : Math.sin(time * 1.1 + phase) * reach - now.x * 0.004));
      fly();
      look();
      renderer.render(scene, camera);
      if (first) {
        first = false;
        onReady?.();
      }
    },
  });

  return {
    canvas: renderer.domElement,
    paint,
    stop() {
      loop.stop();
      stopSizing();
      set.traverse((node) => (node as T.Mesh).geometry?.dispose());
      note.geometry.dispose();
      for (const material of [...sheets, birdPaper, discPaper, starPaper, thread, back, lamp, wordsPaper]) material.dispose();
      wordsTexture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
