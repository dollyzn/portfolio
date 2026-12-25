/**
 * Uma API de pedidos de brinquedo para mostrar o ADR 0013 do react-menu: a
 * requisição chega, o pedido é gravado e a resposta se perde no caminho.
 */

export type LogEntry = {
  id: number;
  kind: "created" | "replayed" | "lost" | "received";
  order: number;
};

export type ApiState = {
  orders: number[];
  /** Respostas guardadas por `Idempotency-Key`. */
  replies: Record<string, number>;
  log: LogEntry[];
};

export const emptyApi: ApiState = { orders: [], replies: {}, log: [] };

export type SendResult = { state: ApiState; response: number | null };

export function sendOrder(
  state: ApiState,
  { key, dropResponse }: { key: string | null; dropResponse: boolean },
): SendResult {
  let next = state.log.length + 1;
  const known = key ? state.replies[key] : undefined;
  const order = known ?? state.orders.length + 1;
  const log: LogEntry[] = [
    ...state.log,
    { id: next++, kind: known ? "replayed" : "created", order },
    { id: next++, kind: dropResponse ? "lost" : "received", order },
  ];
  return {
    state: {
      orders: known ? state.orders : [...state.orders, order],
      replies: key ? { ...state.replies, [key]: order } : state.replies,
      log,
    },
    response: dropResponse ? null : order,
  };
}
