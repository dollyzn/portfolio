import type { Spot } from "./flat";
import type { Lifted } from "./lift";
import type { Answer, Ask } from "./reader.worker";
import type { findSheet, Picture, Trouble } from "./sheet";

/** Quem olha as fotos: uma conta por vez, em outra linha de trabalho. */
export function openEye() {
  const worker = new Worker(new URL("./reader.worker.ts", import.meta.url), { type: "module" });
  const waiting = new Map<number, { done(seen: Answer["seen"]): void; fail(why: unknown): void }>();
  let last = 0;
  worker.onmessage = ({ data: { id, seen } }: MessageEvent<Answer>) => {
    waiting.get(id)?.done(seen);
    waiting.delete(id);
  };
  worker.onerror = (why) => {
    why.preventDefault();
    for (const { fail } of waiting.values()) fail(new Error("leitura"));
    waiting.clear();
  };
  type Job = Ask extends infer One ? (One extends Ask ? Omit<One, "id"> : never) : never;
  const ask = <T>(job: Job) =>
    new Promise<T>((done, fail) => {
      const id = ++last;
      waiting.set(id, { done: done as (seen: Answer["seen"]) => void, fail });
      worker.postMessage({ ...job, id }, [job.picture.data.buffer as ArrayBuffer]);
    });
  return {
    get busy() {
      return waiting.size > 0;
    },
    find: (picture: Picture) => ask<ReturnType<typeof findSheet>>({ job: "find", picture }),
    lift: (picture: Picture, corners: Spot[] | null, trust = false) => ask<Lifted | Trouble>({ job: "lift", picture, corners, trust }),
    stop: () => worker.terminate(),
  };
}
export type Eye = ReturnType<typeof openEye>;
