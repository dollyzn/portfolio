import type { Shape } from "./chart.ts";

/** As silhuetas, em alturas de 0 a 1 ao longo da largura da pedra. O mapa desenha por aqui, e o mar, por uma cópia no shader. */
const bump = (u: number, at: number, wide: number) => Math.max(0, 1 - ((u - at) / wide) ** 2);
export function profileOf(shape: Shape, u: number) {
  const base = Math.max(0, 1 - u * u);
  if (shape === "tooth") return Math.max(base * 0.3, (1 - Math.min(1, Math.abs(u - 0.12) / (u < 0.12 ? 1.05 : 0.8))) ** 1.25);
  if (shape === "horns") return Math.max(base * 0.34, bump(u, -0.5, 0.36), bump(u, 0.46, 0.34) * 0.74);
  if (shape === "table") return Math.min(0.5, (1 - Math.abs(u)) * 2.6);
  if (shape === "hump") return Math.sqrt(base) * 0.62;
  if (shape === "finger") return Math.max(base * 0.24, bump(u, 0.16, 0.25) * 1.15);
  return Math.sqrt(base) * 0.82;
}
/** O furo do arco, no mesmo espaço da silhueta. */
export const HOLE = { u: 0.05, v: 0.2, wide: 0.34, tall: 0.3 };

/** A mesma conta, em GLSL. As duas mudam juntas. */
export const PROFILE = `
float bump(float u, float at, float wide) { float d = (u - at) / wide; return max(0.0, 1.0 - d * d); }
float profileOf(float shape, float u) {
  float base = max(0.0, 1.0 - u * u);
  if (shape < 0.5) return max(base * 0.3, pow(1.0 - min(1.0, abs(u - 0.12) / (u < 0.12 ? 1.05 : 0.8)), 1.25));
  if (shape < 1.5) return max(base * 0.34, max(bump(u, -0.5, 0.36), bump(u, 0.46, 0.34) * 0.74));
  if (shape < 2.5) return min(0.5, (1.0 - abs(u)) * 2.6);
  if (shape < 3.5) return sqrt(base) * 0.62;
  if (shape < 4.5) return max(base * 0.24, bump(u, 0.16, 0.25) * 1.15);
  return sqrt(base) * 0.82;
}
bool holed(float shape, vec2 at) { vec2 d = (at - vec2(${HOLE.u}, ${HOLE.v})) / vec2(${HOLE.wide}, ${HOLE.tall}); return shape > 4.5 && dot(d, d) < 1.0; }`;
