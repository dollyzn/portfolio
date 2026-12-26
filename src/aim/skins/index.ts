import type { SkinId } from "../progress";
import * as body from "./bodies";
import * as grip from "./grips";
import type { Paint } from "./sheet";

export { paint, seeded, type Draw } from "./paint";

type Metal = { color: number; metal: number; rough: number };
type Look = {
  /** A pintura do corpo, e o padrão que se repete no cabo e na coronha. */
  body: Paint;
  grip: Paint;
  /** Miras e filetes acesos. */
  accent: number;
  /** Carregador e boca do cano. */
  trim: Metal;
  /** Cano, gatilho e ferrolho. */
  steel?: Metal;
  /** Verniz por cima da pintura, de 0 a 1. */
  varnish?: number;
  /** Reflexo que muda de cor com o ângulo, de 0 a 1. */
  pearl?: number;
  /** Força da luz própria. */
  power?: number;
  /** Tem texto: o outro lado é virado, para dar para ler. */
  reads?: boolean;
};

export const SKINS: Record<SkinId, Look> = {
  grafite: { body: body.grafite, grip: grip.polymer("#1c1f24"), accent: 0x6aa5ff, trim: { color: 0x16181c, metal: 0.3, rough: 0.6 }, varnish: 0.1, reads: true },
  eletrico: { body: body.eletrico, grip: grip.polymer("#0a1530", "#123a86"), accent: 0x9fe0ff, trim: { color: 0x0b1f52, metal: 0.7, rough: 0.35 }, steel: { color: 0x9db8e8, metal: 1, rough: 0.2 }, varnish: 0.8, power: 1.8 },
  precisao: { body: body.precisao, grip: grip.polymer("#8f97a3", "#c9cfd8"), accent: 0x2f7bff, trim: { color: 0x15181d, metal: 0.3, rough: 0.45 }, varnish: 0.7, reads: true },
  mar: { body: body.mar, grip: grip.waves, accent: 0x5ff2dc, trim: { color: 0x04263a, metal: 0.5, rough: 0.3 }, varnish: 1 },
  neon: { body: body.neon, grip: grip.grid, accent: 0x35f0ff, trim: { color: 0x3a0f5c, metal: 0.6, rough: 0.3 }, steel: { color: 0xff6fc0, metal: 1, rough: 0.22 }, varnish: 0.8, power: 1.5 },
  camuflagem: { body: body.camuflagem, grip: grip.camo, accent: 0xffb648, trim: { color: 0x23261b, metal: 0.2, rough: 0.7 }, steel: { color: 0x4d4f45, metal: 0.8, rough: 0.5 }, varnish: 0 },
  pastel: { body: body.pastel, grip: grip.wood("#7a3d12", "#3d1a06"), accent: 0xffd65a, trim: { color: 0xb3541a, metal: 0, rough: 0.5 }, varnish: 0.35 },
  dragao: { body: body.dragao, grip: grip.leather, accent: 0xff8a2a, trim: { color: 0x2a0708, metal: 0.6, rough: 0.35 }, steel: { color: 0xe0a83c, metal: 1, rough: 0.25 }, varnish: 0.6, power: 2 },
  terminal: { body: body.terminal, grip: grip.circuit, accent: 0x7dff9a, trim: { color: 0x0a120c, metal: 0.4, rough: 0.5 }, varnish: 0.6, power: 1.4, reads: true },
  diamante: { body: body.diamante, grip: grip.planks, accent: 0xc9fffb, trim: { color: 0x2f1f10, metal: 0, rough: 0.8 }, steel: { color: 0xb8c4c8, metal: 0.9, rough: 0.4 }, varnish: 0.9, pearl: 0.7, power: 0.8 },
  abissal: { body: body.abissal, grip: grip.spores, accent: 0xff5fd2, trim: { color: 0x050a1a, metal: 0.5, rough: 0.25 }, steel: { color: 0x3b5c8a, metal: 1, rough: 0.2 }, varnish: 1, pearl: 0.6, power: 2 },
  ovni: { body: body.ovni, grip: grip.cells, accent: 0x7dff9a, trim: { color: 0x59657a, metal: 1, rough: 0.2 }, steel: { color: 0xdfe8f5, metal: 1, rough: 0.12 }, varnish: 0.6, pearl: 0.5, power: 2, reads: true },
  ouro: { body: body.ouro, grip: grip.carbon("#14110c", "#2b2419"), accent: 0xfff0b0, trim: { color: 0xd79a22, metal: 1, rough: 0.24 }, steel: { color: 0xf2c04a, metal: 1, rough: 0.18 }, varnish: 0.4 },
  desarme: { body: body.desarme, grip: grip.polymer("#191b20", "#33363d"), accent: 0xff4030, trim: { color: 0x8a6434, metal: 0, rough: 0.75 }, varnish: 0, power: 1.8, reads: true },
  horizonte: { body: body.horizonte, grip: grip.canvas("#39402c", "#22271a"), accent: 0xff8a4d, trim: { color: 0x2b2f22, metal: 0.2, rough: 0.7 }, varnish: 0.15, power: 1.1 },
  pipo: { body: body.pipo, grip: grip.polymer("#101014", "#e0701a"), accent: 0xfff6ec, trim: { color: 0xb85310, metal: 0.1, rough: 0.35 }, varnish: 0.7, power: 1.5 },
  organismo: { body: body.organismo, grip: grip.cartilage, accent: 0xb8ff3c, trim: { color: 0x0b1013, metal: 0.6, rough: 0.2 }, steel: { color: 0x5d6d75, metal: 1, rough: 0.16 }, varnish: 1, pearl: 0.25, power: 1.8 },
  natal: { body: body.natal, grip: grip.knit, accent: 0xffe27a, trim: { color: 0xa50f1c, metal: 0, rough: 0.25 }, steel: { color: 0xe8bd55, metal: 1, rough: 0.25 }, varnish: 0.9, power: 2.2 },
  reveillon: { body: body.reveillon, grip: grip.carbon("#08090d", "#1a1c24"), accent: 0xffd66e, trim: { color: 0xc8962e, metal: 1, rough: 0.25 }, steel: { color: 0xf0cd7a, metal: 1, rough: 0.18 }, varnish: 1, power: 2 },
};
