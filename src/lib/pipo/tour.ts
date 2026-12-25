import { buildProductionQueue, type PendingUnit } from "../kitchen/production-queue.ts";

/** O passeio do Pipo pela página do react-menu: um pedido, do celular ao estoque. */
export const STOPS = ["phone", "counter", "queue", "kitchen", "stock"] as const;
export type Stop = (typeof STOPS)[number];

export const FLAVORS = ["carne", "queijo"] as const;
export type Flavor = (typeof FLAVORS)[number];
export type Order = Record<Flavor, number>;

export const NUMBER = 12;
export const FIRST: Order = { carne: 2, queijo: 1 };
/** O pedido de trás também entra na fritada: é o que faz a cozinha ter o que juntar. */
export const BEHIND: Order = { carne: 1, queijo: 1 };

const PRICE = 15;
/** Gramas de recheio por pastel, como na receita de verdade. */
const FILLING = 80;
const BEEF = 2000;
const MOST = 5;

export const total = (order: Order) => FLAVORS.reduce((sum, flavor) => sum + order[flavor], 0) * PRICE;

/** Um a mais ou a menos. Pedido vazio não existe. */
export function change(order: Order, flavor: Flavor, by: 1 | -1): Order {
  const next = { ...order, [flavor]: order[flavor] + by };
  return next[flavor] < 0 || next[flavor] > MOST || total(next) === 0 ? order : next;
}

/** A fila de produção, pelo mesmo algoritmo do react-menu. */
export const batches = (order: Order) =>
  buildProductionQueue(
    [order, BEHIND].flatMap((one, orderIndex) =>
      FLAVORS.map(
        (flavor, at): PendingUnit => ({
          orderId: `o${NUMBER + orderIndex}`,
          orderNumber: NUMBER + orderIndex,
          orderIndex,
          lineId: orderIndex * 10 + at,
          itemId: flavor,
          name: flavor,
          addons: [],
          notes: null,
          remaining: one[flavor],
        }),
      ),
    ),
  );

/** Gramas antes e depois da fritada. O queijo é sempre a conta certa: acaba nela. */
export function stock(order: Order) {
  const used = (flavor: Flavor) => (order[flavor] + BEHIND[flavor]) * FILLING;
  return { queijo: { before: used("queijo"), after: 0 }, carne: { before: BEEF, after: BEEF - used("carne") } };
}
