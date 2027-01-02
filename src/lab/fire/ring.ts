import { EMBER, FIRE_PATH, coolOf, PAUSE, readNews, type Gesture, type Kind, type News, type Spark } from "./protocol.ts";

/** A roda vista deste aparelho. Sem serviço, a fogueira continua, e quem está nela sabe que está só. */
export type RingState = "joining" | "in" | "alone" | "full" | "asleep";
export type RingView = { state: RingState; here: number; all: number };
const REOPEN = [1000, 2500, 6000, 15_000, 30_000];
/** O próprio aparelho conta o que já fez: o que o serviço devolve sobre ele mesmo não se repete. */
export type Deed = { id: number; kind: Kind; note: number; mine: boolean };
type Options = {
  onView(view: RingView): void;
  onDeed(deed: Deed): void;
  onCome(id: number): void;
  onGo(id: number): void;
  url?: string;
  socket?(url: string): WebSocket;
  clock?(): number;
};
export const ringUrl = () => Object.assign(new URL(FIRE_PATH, location.href), { protocol: location.protocol === "https:" ? "wss:" : "ws:" }).href;

export function createRing({ onView, onDeed, onCome, onGo, url, socket: dial = (to) => new WebSocket(to), clock = () => performance.now() }: Options) {
  let socket: WebSocket | null = null;
  let me = 1;
  let sparks = new Map<number, Spark>([[me, { id: me, turn: 90, far: 62 }]]);
  let view: RingView = { state: "joining", here: 1, all: 1 };
  let heat = { value: 0.7, at: clock() };
  let tries = 0;
  let again: ReturnType<typeof setTimeout> | undefined;
  let trailing: ReturnType<typeof setTimeout> | undefined;
  let closed = true;
  const last: Partial<Record<Kind | "move", number>> = {};

  const show = (next: Partial<RingView>) => {
    view = { ...view, here: sparks.size, ...next };
    onView(view);
  };
  const warm = () => coolOf(heat.value, (clock() - heat.at) / 1000);
  /** Só eu fico: os outros somem quando a ligação cai, porque não dá para saber se ainda estão lá. */
  const solo = (state: RingState) => {
    const mine = sparks.get(me)!;
    for (const id of sparks.keys()) if (id !== me) onGo(id);
    sparks = new Map([[me, mine]]);
    show({ state, all: 1 });
  };
  const hear = (news: News) => {
    if (news.is === "no") {
      solo(news.why === "idle" ? "asleep" : "full");
      // Cheia, ela tenta de novo mais tarde. Quem adormeceu acorda quando quiser.
      closed = news.why === "idle";
      return;
    }
    if (news.is === "ring") {
      const before = new Set(sparks.keys());
      const mine = sparks.get(me);
      tries = 0;
      before.delete(me);
      me = news.me;
      sparks = new Map(news.sparks.map((spark) => [spark.id, spark]));
      // Quem volta de uma queda continua onde estava.
      if (mine && view.state === "in") Object.assign(sparks.get(me) ?? {}, { turn: mine.turn, far: mine.far });
      heat = { value: news.heat, at: clock() };
      for (const id of before) if (!sparks.has(id)) onGo(id);
      for (const id of sparks.keys()) if (id !== me && !before.has(id)) onCome(id);
      return show({ state: "in", all: news.all });
    }
    if (news.is === "come") {
      sparks.set(news.spark.id, news.spark);
      onCome(news.spark.id);
      return show({ all: news.all });
    }
    if (news.is === "gone") {
      if (sparks.delete(news.id)) onGo(news.id);
      return show({ all: news.all });
    }
    for (const spark of news.moved) if (spark.id !== me && sparks.has(spark.id)) sparks.set(spark.id, spark);
    for (const one of news.done) if (one.id !== me && sparks.has(one.id)) onDeed({ ...one, mine: false });
    if (news.heat !== undefined) heat = { value: news.heat, at: clock() };
    if (news.all !== undefined) show({ all: news.all });
  };
  const join = () => {
    clearTimeout(again);
    if (closed || socket) return;
    const made = dial(url ?? ringUrl());
    socket = made;
    made.onmessage = ({ data }) => {
      const news = socket === made ? readNews(String(data)) : null;
      if (news) hear(news);
    };
    made.onclose = () => {
      if (socket !== made) return;
      socket = null;
      if (view.state === "in" || view.state === "joining") solo("alone");
      if (!closed) again = setTimeout(join, REOPEN[Math.min(tries++, REOPEN.length - 1)]);
    };
    made.onerror = () => made.close();
  };
  const send = (gesture: Gesture) => socket?.readyState === 1 && socket.send(JSON.stringify(gesture));

  return {
    get view() {
      return view;
    },
    get me() {
      return me;
    },
    get sparks(): ReadonlyMap<number, Spark> {
      return sparks;
    },
    get heat() {
      return Math.max(EMBER, warm());
    },
    /** Entra na roda, ou volta para ela. */
    open() {
      if (!closed) return;
      closed = false;
      tries = 0;
      show({ state: "joining" });
      join();
    },
    /** Sai sem deixar nada: a aba escondida não fica sentada à roda. */
    close() {
      closed = true;
      clearTimeout(again);
      clearTimeout(trailing);
      const made = socket;
      socket = null;
      made?.close();
      if (sparks.size > 1) solo("alone");
    },
    move(turn: number, far: number) {
      const mine = sparks.get(me)!;
      Object.assign(mine, { turn: ((Math.round(turn) % 360) + 360) % 360, far: Math.round(Math.max(0, Math.min(100, far))) });
      const now = clock();
      const wait = PAUSE.move - (now - (last.move ?? -Infinity));
      clearTimeout(trailing);
      const tell = () => {
        last.move = clock();
        send({ do: "move", turn: mine.turn, far: mine.far });
      };
      // O último lugar sempre chega: senão, a faísca pararia no meio do caminho para os outros.
      if (wait <= 0) tell();
      else trailing = setTimeout(tell, wait);
    },
    /** Devolve se o gesto valeu: cada um tem o seu descanso. */
    act(kind: Kind, note = 0) {
      const now = clock();
      if (now - (last[kind] ?? -Infinity) < PAUSE[kind]) return false;
      last[kind] = now;
      send(kind === "note" ? { do: kind, note } : { do: kind });
      if (kind === "log" || kind === "blow") heat = { value: Math.min(1, warm() + (kind === "log" ? 0.28 : 0.05)), at: now };
      onDeed({ id: me, kind, note, mine: true });
      return true;
    },
  };
}
export type Ring = ReturnType<typeof createRing>;
