import * as T from "three";
import { paint } from "../skins";

export const CODE = "7355608";
/** Do primeiro apito até o fim. */
const FUSE = 22;

type Hooks = { beep(at: T.Vector3, sharp: boolean): void; onKey(): void; onDefuse(at: T.Vector3): void; onBlow(at: T.Vector3): void };

/** Um pacote com teclado e visor. Cada tiro aperta a próxima tecla; no teclado de verdade, dá para digitar o código. */
export function createBomb({ beep, onKey, onDefuse, onBlow }: Hooks) {
  const root = new T.Group();
  const add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  };
  const wrap = new T.MeshStandardMaterial({ color: 0xb98a4e, roughness: 0.85 });
  const tape = new T.MeshStandardMaterial({ color: 0x23262d, roughness: 0.7 });
  for (const x of [-0.24, 0, 0.24]) add(new T.BoxGeometry(0.22, 0.62, 0.2), wrap, x, 0.31, 0);
  for (const y of [0.12, 0.5]) add(new T.BoxGeometry(0.74, 0.07, 0.22), tape, 0, y, 0);
  add(new T.BoxGeometry(0.46, 0.3, 0.08), tape, 0, 0.33, 0.13);
  for (const [color, x] of [[0xd8322f, -0.3], [0x2f6bff, 0.3]] as const) {
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(x, 0.6, 0.06), new T.Vector3(x * 0.9, 0.78, 0.2), new T.Vector3(x * 0.5, 0.46, 0.17));
    root.add(new T.Mesh(new T.TubeGeometry(curve, 12, 0.014, 6), new T.MeshStandardMaterial({ color, roughness: 0.5 })));
  }

  let typed = "";
  const drawFace = (g: CanvasRenderingContext2D, w: number, h: number) => {
    g.fillStyle = "#0b1a10";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#6dff8a";
    g.font = "700 60px ui-monospace, monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(typed.padEnd(CODE.length, "·"), w / 2, h / 2 + 4);
  };
  const map = paint(256, 96, drawFace);
  const redraw = () => {
    const source = map.image as HTMLCanvasElement;
    const pen = source.getContext("2d");
    if (pen) drawFace(pen, source.width, source.height);
    map.needsUpdate = true;
  };
  add(new T.PlaneGeometry(0.4, 0.15), new T.MeshBasicMaterial({ map, toneMapped: false }), 0, 0.38, 0.172);
  const red = new T.MeshBasicMaterial({ color: 0x3a0a0a, toneMapped: false });
  add(new T.SphereGeometry(0.032, 12, 8), red, 0, 0.66, 0.04);
  const glow = new T.PointLight(0xff2a2a, 0, 4, 1.6);

  let left = 0;
  let next = 0;
  let flash = 0;
  const armed = () => root.visible;
  const hide = () => {
    root.visible = false;
    glow.intensity = 0;
  };
  hide();
  // Fora do pacote, sempre em cena: uma luz que aparece no meio do jogo obriga a refazer todos os materiais.
  const shine = () => glow.position.copy(root.localToWorld(new T.Vector3(0, 0.9, 0.4)));
  const middle = () => root.getWorldPosition(new T.Vector3()).setY(0.4);

  return {
    root,
    glow,
    armed,
    hide,
    plant() {
      typed = "";
      redraw();
      left = FUSE;
      next = 0;
      root.visible = true;
      root.updateWorldMatrix(true, false);
      shine();
    },
    press(key: string) {
      if (!armed()) return false;
      // Errou: começa de novo, a não ser que a tecla já seja o primeiro número.
      typed = CODE.startsWith(typed + key) ? typed + key : CODE.startsWith(key) ? key : "";
      redraw();
      onKey();
      if (typed !== CODE) return true;
      hide();
      onDefuse(middle());
      return true;
    },
    /** A próxima tecla certa: é o que um tiro faz. */
    nudge() {
      this.press(CODE[typed.length]);
    },
    update(delta: number) {
      if (!armed()) return;
      left -= delta;
      flash = Math.max(0, flash - delta * 6);
      red.color.setRGB(0.25 + flash * 1.8, 0.03, 0.03);
      glow.intensity = flash * 5;
      if ((next -= delta) <= 0) {
        // Cada vez mais rápido.
        next = Math.max(0.12, (left / FUSE) * 1.05);
        flash = 1;
        beep(middle(), left < 5);
      }
      if (left > 0) return;
      hide();
      onBlow(middle());
    },
  };
}
