import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { paint } from "../skins";
import { santaHat } from "./festive";
import type { Prop } from "./world";

type Mood = "calmo" | "busca" | "pergunta" | "feliz" | "triste" | "tonto";
type Hooks = {
  /** Os dois tons da voz dele: subindo quando está bem, descendo quando não. */
  chirp(at: T.Vector3, notes: readonly number[]): void;
  onAsk(): void;
  onAnswer(approved: boolean, at: T.Vector3): void;
  onHurt(at: T.Vector3): void;
};

const VOICE: Partial<Record<Mood, readonly number[]>> = { pergunta: [620, 780, 1040], feliz: [780, 1040, 1320, 1560], triste: [620, 460], tonto: [900, 540, 700, 380] };

/** Olhos e boca em pontos de LED: `#` acende. */
const FACES: Record<Mood, readonly string[]> = {
  calmo: ["..............", "..##......##..", "..##......##..", "..##......##..", "..............", ".....####....."],
  busca: ["..............", "....##......##", "....##......##", "....##......##", "..............", ".....####....."],
  pergunta: ["..##......##..", "..##......##..", "..##......##..", "..............", "......##......", "......##......"],
  feliz: ["..##......##..", ".#..#....#..#.", "..............", "....#....#....", ".....####.....", ".............."],
  triste: ["..............", "..##......##..", "..##......##..", "..............", ".....####.....", "....#....#...."],
  tonto: [".#.#......#.#.", "..#........#..", ".#.#......#.#.", "..............", "....#.##.#....", "....##..##...."],
};
/** A altura do pedido, por cima dele. */
const HIGH = 2.95;
const BLINK = ["..............", "..............", "..##......##..", "..............", "..............", ".....####....."];

const drawFace = (rows: readonly string[]) => (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = "#0a0a0d";
  g.fillRect(0, 0, w, h);
  const cell = w / 16;
  const top = (h - rows.length * cell) / 2;
  rows.forEach((row, y) =>
    [...row].forEach((dot, x) => {
      g.fillStyle = dot === "#" ? "#fff6ec" : "rgba(255,246,236,.05)";
      g.fillRect((x + 1) * cell + cell * 0.1, top + y * cell + cell * 0.1, cell * 0.8, cell * 0.8);
    }),
  );
};

/**
 * O Pipo, o assistente do react-menu, na orla. Quando o queijo do carrinho
 * acaba, ele sai de trás do balcão com a reposição pronta e espera alguém
 * aprovar a tiros. Só repõe com um sim, como no sistema de verdade.
 */
export function createPipo({ from, to, festive }: { from: T.Vector3; to: T.Vector3; festive: boolean }, { chirp, onAsk, onAnswer, onHurt }: Hooks) {
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  root.scale.setScalar(1.35);
  const add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, parent: T.Object3D = body) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const shell = new T.MeshStandardMaterial({ color: 0xd9701f, roughness: 0.32, envMapIntensity: 0.7, emissive: 0x5a2606, emissiveIntensity: 0.5 });
  const trim = new T.MeshStandardMaterial({ color: 0xe9c3a2, roughness: 0.45 });
  add(new RoundedBoxGeometry(1.24, 0.94, 0.7, 5, 0.22), shell, 0, 0.5, 0);
  for (const x of [-0.66, 0.66]) add(new T.SphereGeometry(0.13, 16, 12), trim, x, 0.5, 0);
  add(new T.CylinderGeometry(0.02, 0.02, 0.3, 8), trim, 0, 1.08, 0);
  add(new T.CylinderGeometry(0.09, 0.12, 0.06, 16), trim, 0, 0.97, 0);
  const bulb = new T.MeshBasicMaterial({ color: 0xffb27a, toneMapped: false });
  add(new T.SphereGeometry(0.075, 16, 12), bulb, 0, 1.27, 0);
  add(new RoundedBoxGeometry(1, 0.66, 0.08, 4, 0.04), new T.MeshStandardMaterial({ color: 0x0a0a0d, roughness: 0.2 }), 0, 0.51, 0.33);
  const map = paint(256, 160, drawFace(FACES.calmo));
  add(new T.PlaneGeometry(0.92, 0.575), new T.MeshBasicMaterial({ map, toneMapped: false }), 0, 0.51, 0.375);
  if (festive) {
    const hat = santaHat();
    hat.scale.setScalar(0.42);
    hat.position.set(-0.34, 0.96, 0);
    hat.rotation.z = 0.22;
    body.add(hat);
  }

  let shown: readonly string[] | null = null;
  const show = (rows: readonly string[]) => {
    if (rows === shown) return;
    shown = rows;
    const canvas = map.image as HTMLCanvasElement;
    const pen = canvas.getContext("2d");
    if (pen) drawFace(rows)(pen, canvas.width, canvas.height);
    map.needsUpdate = true;
  };

  // O pedido de aprovação flutua do lado dele. Só desenhos: serve nos dois idiomas.
  const panel = new T.Group();
  panel.position.copy(to).add(new T.Vector3(0.1, HIGH, 0));
  panel.scale.setScalar(1.2);
  const board = paint(512, 224, (g, w, h) => {
    g.fillStyle = "#170a2c";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#ffb347";
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
    // Uma fatia de queijo.
    g.fillStyle = "#ffd257";
    g.beginPath();
    g.moveTo(44, 132);
    g.lineTo(150, 66);
    g.lineTo(162, 132);
    g.fill();
    g.fillStyle = "#f2b632";
    g.fillRect(44, 132, 118, 38);
    g.fillStyle = "#c98a17";
    for (const [x, y, r] of [[76, 151, 9], [120, 146, 12], [128, 108, 10]]) {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
    g.textBaseline = "middle";
    g.font = "700 76px system-ui, sans-serif";
    g.fillStyle = "#ff8f86";
    g.fillText("0", 182, h / 2 + 4);
    g.fillStyle = "#c9bfe6";
    g.fillText("→", 248, h / 2);
    g.fillStyle = "#7dffb8";
    g.fillText("5 kg", 338, h / 2 + 4, 154);
  });
  add(new T.PlaneGeometry(2, 0.875), new T.MeshBasicMaterial({ map: board, toneMapped: false }), 0, 0.42, 0, panel);
  const button = (x: number, color: number, mark: string) => {
    const face = paint(128, 128, (g, w, h) => {
      g.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#0b0d11";
      g.font = "800 96px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(mark, w / 2, h / 2 + 6);
    });
    const side = new T.MeshBasicMaterial({ color, toneMapped: false });
    const front = new T.MeshBasicMaterial({ map: face, toneMapped: false });
    const mesh = new T.Mesh(new T.BoxGeometry(0.92, 0.46, 0.12), [side, side, side, side, front, side]);
    face.repeat.set(2, 1);
    face.offset.set(-0.5, 0);
    face.wrapS = T.ClampToEdgeWrapping;
    mesh.position.set(x, -0.32, 0.02);
    panel.add(mesh);
    return mesh;
  };
  const no = button(-0.52, 0xff7a70, "✕");
  const yes = button(0.52, 0x5affa0, "✓");
  const glow = new T.PointLight(0xffb27a, 0, 5, 1.6);
  // Fora dele, sempre em cena: uma luz que aparece no meio do jogo obriga a refazer todos os materiais.
  glow.position.copy(to).add(new T.Vector3(0, 1.6, 1.35));

  let mood: Mood = "calmo";
  /** Onde ele está no caminho: 0 atrás do carrinho, 1 do lado de fora. */
  let way = 0;
  let going = 0;
  let clock = 0;
  let dizzy = 0;
  let stay = 0;
  let asking = false;
  let shifted = 0;
  const feel = (next: Mood) => {
    mood = next;
    const notes = VOICE[next];
    if (notes) chirp(root.position, notes);
  };
  const ask = (value: boolean) => {
    asking = value;
    // Cada botão é um segredo por si: a mira só enxerga o que está visível.
    panel.visible = yes.visible = no.visible = value;
  };
  const reset = () => {
    ask(false);
    way = going = dizzy = stay = 0;
    mood = "calmo";
    root.visible = false;
    glow.intensity = 0;
  };
  const answer = (approved: boolean) => {
    if (!asking) return;
    ask(false);
    feel(approved ? "feliz" : "triste");
    stay = approved ? 3.4 : 2;
    onAnswer(approved, panel.position);
  };
  reset();

  const props: Prop[] = [
    { object: yes, hit: () => answer(true) },
    { object: no, hit: () => answer(false) },
    {
      object: root,
      hit() {
        if (dizzy) return;
        dizzy = 1.6;
        chirp(root.position, VOICE.tonto!);
        onHurt(root.position.clone().setY(0.8));
      },
    },
    // Entre um botão e outro: não responde nada, mas também não conta como erro.
    { object: panel, hit() {} },
  ];

  return {
    objects: [root, panel, glow],
    props,
    reset,
    /** Leva o caminho dele, o pedido e a luz para o lado, a partir de onde nasceram. */
    shift(by: number) {
      const step = by - shifted;
      shifted = by;
      for (const at of [from, to, root.position, panel.position, glow.position]) at.x += step;
    },
    /** Ainda está por aí: não precisa chamar de novo. */
    busy: () => root.visible,
    call() {
      root.visible = true;
      mood = "busca";
      going = 1;
    },
    update(delta: number) {
      if (!root.visible) return;
      clock += delta;
      dizzy = Math.max(0, dizzy - delta);
      const moving = !dizzy && way !== going;
      if (moving) {
        way = T.MathUtils.clamp(way + Math.sign(going - way) * delta * 0.55, 0, 1);
        if (way === 1 && going === 1) {
          feel("pergunta");
          ask(true);
          onAsk();
        }
        if (way === 0 && going === 0) return reset();
      }
      if (stay && (stay -= delta) <= 0) {
        stay = 0;
        mood = "calmo";
        going = 0;
      }
      root.position.lerpVectors(from, to, way);
      // Um cabeção sem pernas anda aos pulos.
      const hop = moving ? Math.abs(Math.sin(way * Math.PI * 5)) : mood === "feliz" ? Math.abs(Math.sin(clock * 7)) : 0;
      body.position.y = hop * (mood === "feliz" ? 0.55 : 0.4) + Math.sin(clock * 2.2) * 0.02;
      body.scale.set(1 + (moving && hop < 0.25 ? 0.06 : 0), 1 - (moving && hop < 0.25 ? 0.09 : 0), 1);
      // Olha para quem joga, ou para onde vai.
      const facing = Math.atan2(-root.position.x, -root.position.z);
      const turn = moving ? Math.sign(going - way) * 0.7 : 0;
      body.rotation.y = facing + turn + (dizzy ? Math.sin(dizzy * 14) * 0.7 : mood === "feliz" ? Math.sin(clock * 7) * 0.35 : 0);
      body.rotation.z = dizzy ? Math.sin(dizzy * 20) * 0.18 : mood === "pergunta" ? 0.1 : mood === "triste" ? -0.08 : 0;
      panel.rotation.y = facing;
      panel.position.y = HIGH + Math.sin(clock * 1.8) * 0.05;
      const blink = clock % 3.4 < 0.12 && (mood === "calmo" || mood === "busca");
      show(dizzy ? FACES.tonto : blink ? BLINK : FACES[mood]);
      const light = asking ? 0.6 + Math.sin(clock * 6) * 0.4 : 0.8;
      bulb.color.setRGB(1.2 * light, 0.75 * light, 0.45 * light);
      glow.intensity = 3 * light;
    },
  };
}
