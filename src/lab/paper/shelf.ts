import type { Saved } from "./world";

/** A gaveta dos bichos: um banco do próprio navegador. Nada daqui sai do aparelho. */
const [NAME, STORE] = ["nsantos:papel-vivo", "bichos"];
/** Quantos cabem no mundo. */
export const ROOM = 12;

const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const ask = indexedDB.open(NAME, 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore(STORE, { keyPath: "id" });
    ask.onsuccess = () => done(ask.result);
    ask.onerror = ask.onblocked = () => fail(ask.error);
  });
async function work<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) {
  const base = await open();
  try {
    return await new Promise<T>((done, fail) => {
      const deal = base.transaction(STORE, mode);
      const ask = act(deal.objectStore(STORE));
      deal.oncomplete = () => done(ask.result);
      deal.onerror = deal.onabort = () => fail(deal.error);
    });
  } finally {
    base.close();
  }
}
/** Sem banco, como em uma janela anônima antiga, os bichos só vivem até a página fechar. */
const calm = <T>(work: Promise<T>, otherwise: T) => work.catch((): T => otherwise);

export const shelf = {
  all: () => calm(work<Saved[]>("readonly", (store) => store.getAll()), []),
  keep: (one: Saved) => calm(work("readwrite", (store) => store.put(one)).then(() => true), false),
  drop: (id: number) => calm(work("readwrite", (store) => store.delete(id)).then(() => true), false),
  clear: () => calm(work("readwrite", (store) => store.clear()).then(() => true), false),
};
