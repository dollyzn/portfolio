import type { Point } from "./pond.ts";

/**
 * A costura entre duas telas: qual lado de uma encosta em qual lado da outra. Cada lado
 * é medido a partir do meio, no sentido do relógio. Encostados, os dois lados correm em
 * sentidos contrários, e é só isso que muda de uma tela para a outra, seja qual for o
 * par de lados ou o tamanho de cada uma.
 */
export const SIDES = ["left", "right", "top", "bottom"] as const;
export type Side = (typeof SIDES)[number];
export type Size = { width: number; height: number };
/** `shift` é o quanto uma tela está deslocada em relação à outra ao longo da costura. */
export type Seam = { mine: Side; theirs: Side; shift: number };
/** Um lugar visto da costura: ao longo dela e para fora da tela. */
export type Spot = { along: number; out: number };

const OPPOSITE: Record<Side, Side> = { left: "right", right: "left", top: "bottom", bottom: "top" };
/** Para onde cada lado olha, em radianos. */
const OUTWARD: Record<Side, number> = { right: 0, bottom: Math.PI / 2, left: Math.PI, top: -Math.PI / 2 };
/** O quanto as telas precisam se encostar, no mínimo, como parte da menor. */
const TOUCH = 0.4;

export const facing = (mine: Side): Seam => ({ mine, theirs: OPPOSITE[mine], shift: 0 });
/** A mesma costura, vista do outro aparelho. */
export const mirror = ({ mine, theirs, shift }: Seam): Seam => ({ mine: theirs, theirs: mine, shift });
export const longOf = (side: Side, { width, height }: Size) => (side === "left" || side === "right" ? height : width);

export function spotOf(side: Side, { width, height }: Size, { x, y }: Point): Spot {
  switch (side) {
    case "top":
      return { along: x - width / 2, out: -y };
    case "right":
      return { along: y - height / 2, out: x - width };
    case "bottom":
      return { along: width / 2 - x, out: y - height };
    case "left":
      return { along: height / 2 - y, out: -x };
  }
}

export function pointOf(side: Side, { width, height }: Size, { along, out }: Spot): Point {
  switch (side) {
    case "top":
      return { x: width / 2 + along, y: -out };
    case "right":
      return { x: width + out, y: height / 2 + along };
    case "bottom":
      return { x: width / 2 - along, y: height + out };
    case "left":
      return { x: -out, y: height / 2 - along };
  }
}

/** O rumo contado a partir da saída, para valer em qualquer tela. */
export const headingOf = (side: Side, angle: number) => Math.atan2(Math.sin(angle - OUTWARD[side]), Math.cos(angle - OUTWARD[side]));
/** O mesmo rumo para quem entra por este lado. */
export const angleIn = (side: Side, heading: number) => OUTWARD[side] + heading + Math.PI;

/** O pedaço do meu lado que encosta no outro. */
export function openingOf({ mine, theirs, shift }: Seam, here: Size, there: Size): [number, number] {
  const [half, other] = [longOf(mine, here) / 2, longOf(theirs, there) / 2];
  return [Math.max(-half, shift - other), Math.min(half, shift + other)];
}

/** De um dedo que saiu por um lado e entrou pelo outro, a costura. Ela nunca fica estreita demais para um peixe. */
export function seamFrom(mine: Side, along: number, theirs: Side, other: number, here: Size, there: Size): Seam {
  const [half, far] = [longOf(mine, here) / 2, longOf(theirs, there) / 2];
  const most = half + far - Math.min(half, far) * 2 * TOUCH;
  return { mine, theirs, shift: Math.max(-most, Math.min(most, along + other)) };
}
