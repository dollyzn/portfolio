/**
 * O robô da demonstração: uma fila de faturas, três janelas e quatro jeitos de
 * dar errado. Aqui só tem o que ele faz e em que ordem. Quem desenha é
 * `components/robot`, que também conta o tempo para ele, em `tick`.
 */
export const WAYS = ["portal", "value", "popup", "kill"] as const;
export type Way = (typeof WAYS)[number];

export const FIELDS = ["name", "cnpj", "number", "due", "amount"] as const;
export type Field = (typeof FIELDS)[number];

export type App = "portal" | "paper" | "erp";
/** Onde a mão do robô pode estar. */
export type Spot = "user" | "pass" | "enter" | "download" | "save" | "later" | Field;
/** O que falta: baixar, ler ou lançar. */
export type Step = 0 | 1 | 2;

export type Bill = {
  id: number;
  name: string;
  cnpj: string;
  number: string;
  due: string;
  /** O que foi combinado, e o que veio escrito na fatura. */
  asked: string;
  amount: string;
  state: "waiting" | "doing" | "done" | "person" | "returned";
  step: Step;
  approved?: boolean;
  /** Já está no ERP, mesmo que o robô não tenha tido tempo de anotar. */
  saved?: boolean;
  /** Caiu no meio do lançamento: antes de digitar, procura a nota. */
  unsure?: boolean;
};

type Values = Record<string, string | number>;
export type SayKey =
  | "ready" | "starting" | "again" | `armed.${Way}` | "down" | "up" | "popup" | "differs" | "resumed" | "approved" | "returned"
  | "end.clean" | "end.saved" | "end.waiting";
export type LogKey =
  | "login" | "downloaded" | "down" | "retry" | "up" | "popup" | "closed" | "retype" | "differs" | "same" | "approved"
  | "saved" | "found" | "missing" | "resumed" | "returned" | "end";
export type Entry = { id: number; clock: number; key: LogKey; values?: Values; tone?: "warn" | "ok" };

export type State = {
  status: "idle" | "working" | "done";
  running: boolean;
  /** Segundos desde as 8 da manhã. */
  clock: number;
  front: App;
  opened: App[];
  view: "login" | "list" | "down";
  user: string;
  pass: string;
  /** De 0 a 1. */
  download: number | null;
  bill: Bill | null;
  read: Field[];
  differs: boolean;
  form: Partial<Record<Field, string>>;
  foot: "ready" | "searching" | "missing" | "found" | "saved";
  hand: Spot | null;
  typing: Spot | null;
  pressed: Spot | null;
  popup: boolean;
  power: "on" | "off" | "starting" | "resuming";
  bills: Bill[];
  armed: Way[];
  /** A regra que acabou de valer. */
  rule: Way | null;
  log: Entry[];
  say: { key: SayKey; values?: Values };
};

const SUPPLIERS = [
  ["Energia Exemplo", "00.000.001/0001-00", 4817, "1.284,90"],
  ["Águas Exemplo", "00.000.002/0001-00", 932, "316,45"],
  ["Fibra Exemplo", "00.000.003/0001-00", 7705, "249,90"],
  ["Papelaria Exemplo", "00.000.004/0001-00", 1158, "582,30"],
  ["Gás Exemplo", "00.000.005/0001-00", 2046, "428,70"],
  ["Limpeza Exemplo", "00.000.006/0001-00", 3391, "760,00"],
] as const;
const WRONG = "9.999,00";
const FIRST = 4;
const LOG_SIZE = 14;
/** O relógio da cena corre um pouco mais que o de verdade. */
const HASTE = 1.6;
/** Depois da primeira nota, quem assiste já entendeu. */
const PRACTICED = 0.72;

export const money = (amount: string) => `R$\u00a0${amount}`;
const two = (value: number) => String(value).padStart(2, "0");

function makeBill(id: number): Bill {
  const [name, cnpj, number, amount] = SUPPLIERS[id % SUPPLIERS.length];
  return {
    id,
    name,
    cnpj,
    number: String(number + Math.floor(id / SUPPLIERS.length)).padStart(4, "0"),
    due: `${two(10 + ((id * 2) % 18))}/02/2027`,
    asked: amount,
    amount,
    state: "waiting",
    step: 0,
  };
}

const UNPLUGGED = Symbol("puxaram da tomada");
const RESET = Symbol("começou de novo");

const fresh = (): State => ({
  status: "idle",
  running: false,
  clock: 0,
  front: "portal",
  opened: ["portal"],
  view: "login",
  user: "",
  pass: "",
  download: null,
  bill: null,
  read: [],
  differs: false,
  form: {},
  foot: "ready",
  hand: null,
  typing: null,
  pressed: null,
  popup: false,
  power: "on",
  bills: Array.from({ length: FIRST }, (_, id) => makeBill(id)),
  armed: [],
  rule: null,
  log: [],
  say: { key: "ready" },
});

export class Robot {
  state = fresh();
  private still = false;
  private listeners = new Set<() => void>();
  private pending: { left: number; done: () => void; stop: (why: symbol) => void } | null = null;
  private time = 0;
  private entries = 0;
  private logged = false;
  private finished = 0;
  private recovered = 0;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  read = () => this.state;

  /* ── O que a pessoa faz ── */

  /** Quem pede menos movimento vê o campo preenchido de uma vez. */
  prefer(still: boolean) {
    this.still = still;
  }

  start(key: SayKey = "starting") {
    this.reset();
    this.set({ running: true, say: { key } });
    void this.work();
  }

  toggle() {
    if (this.state.status === "working") this.set({ running: !this.state.running });
    else this.start(this.state.status === "idle" ? "starting" : "again");
  }

  disturb(way: Way) {
    if (this.state.armed.includes(way)) return;
    if (this.state.status !== "working" && !this.state.bills.some((bill) => bill.state === "person")) this.reset();
    this.set({ armed: [...this.state.armed, way], running: true, say: { key: `armed.${way}` } });
    if (this.state.status !== "working") void this.work();
    if (way === "kill") this.pending?.stop(UNPLUGGED);
  }

  decide(id: number, approved: boolean) {
    const bill = this.state.bills.find((each) => each.id === id);
    if (bill?.state !== "person") return;
    this.change(id, approved ? { approved, state: "waiting", step: 1 } : { state: "returned" });
    if (!approved) this.log("returned", { name: bill.name });
    this.set({ say: { key: approved ? "approved" : "returned", values: { name: bill.name } } });
    if (!approved || this.state.status === "working") return;
    this.set({ running: true });
    void this.work();
  }

  /** Passaram `gap` milissegundos. */
  tick(gap: number) {
    if (!this.state.running || !this.pending) return;
    this.time += gap * HASTE;
    const clock = Math.floor(this.time / 1000);
    if (clock !== this.state.clock) this.set({ clock });
    this.pending.left -= gap;
    if (this.pending.left > 0) return;
    const { done } = this.pending;
    this.pending = null;
    done();
  }

  /* ── O que ele faz ── */

  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private change(id: number, patch: Partial<Bill>) {
    const bills = this.state.bills.map((bill) => (bill.id === id ? { ...bill, ...patch } : bill));
    this.set({ bills, bill: this.state.bill?.id === id ? { ...this.state.bill, ...patch } : this.state.bill });
  }

  private log(key: LogKey, values?: Values, tone?: Entry["tone"]) {
    this.set({ log: [...this.state.log, { id: this.entries++, clock: this.state.clock, key, values, tone }].slice(-LOG_SIZE) });
  }

  private reset() {
    this.pending?.stop(RESET);
    this.time = this.entries = this.finished = this.recovered = 0;
    this.logged = false;
    this.state = fresh();
    this.set({});
  }

  private wait(ms: number) {
    return new Promise<void>((done, fail) => {
      const stop = (why: symbol) => {
        this.pending = null;
        fail(why);
      };
      this.pending = { left: ms * (this.finished ? PRACTICED : 1), done, stop };
    });
  }

  private show(front: App) {
    this.set({ front, opened: [...new Set([...this.state.opened, front])] });
  }

  private disarm(way: Way) {
    this.set({ armed: this.state.armed.filter((each) => each !== way), rule: way });
  }

  private async work() {
    this.set({ status: "working" });
    try {
      for (;;) {
        const { bills } = this.state;
        const bill = bills.find((each) => each.state === "doing") ?? bills.find((each) => each.state === "waiting");
        if (bill) await this.handle(bill.id);
        // Armaram alguma coisa e a fila acabou: chega mais uma fatura.
        else if (this.state.armed.length > 0) this.set({ bills: [...bills, makeBill(bills.length)] });
        else break;
      }
      this.finish();
    } catch (why) {
      if (why !== RESET) throw why;
    }
  }

  private async handle(id: number) {
    const now = () => this.state.bills.find((bill) => bill.id === id)!;
    try {
      this.change(id, { state: "doing" });
      this.set({ bill: now() });
      if (now().step < 1) {
        await this.fetch(now());
        this.change(id, { step: 1 });
      }
      if (now().step < 2) {
        if (!(await this.check(id))) return;
        this.change(id, { step: 2 });
      }
      await this.enter(now());
      this.finished++;
      this.change(id, { state: "done", unsure: false });
    } catch (why) {
      if (why !== UNPLUGGED) throw why;
      await this.restart(now());
    }
  }

  /** Olhar antes de agir: tem algo na frente? */
  private async look() {
    if (!this.state.armed.includes("popup")) return;
    this.disarm("popup");
    this.set({ popup: true, typing: null, say: { key: "popup" } });
    this.log("popup", undefined, "warn");
    await this.wait(950);
    this.set({ hand: "later" });
    await this.wait(560);
    this.set({ pressed: "later" });
    await this.wait(150);
    this.set({ pressed: null, popup: false });
    this.log("closed", undefined, "ok");
    this.recovered++;
    await this.wait(420);
  }

  private async reach(hand: Spot) {
    await this.look();
    this.set({ hand });
    await this.wait(520);
  }

  private async click(spot: Spot) {
    await this.reach(spot);
    this.set({ pressed: spot });
    await this.wait(130);
    this.set({ pressed: null });
    await this.wait(90);
  }

  private async type(spot: "user" | "pass" | Field, text: string): Promise<void> {
    const put = (value: string) => this.set(spot === "user" || spot === "pass" ? { [spot]: value } : { form: { ...this.state.form, [spot]: value } });
    await this.reach(spot);
    this.set({ typing: spot });
    for (let length = this.still ? text.length : 1; length <= text.length; length++) {
      if (this.state.armed.includes("popup") && length > 2) {
        await this.look();
        this.log("retype");
        return this.type(spot, text);
      }
      put(text.slice(0, length));
      await this.wait(34);
    }
    await this.wait(100);
    this.set({ typing: null });
  }

  private async fetch(bill: Bill) {
    this.show("portal");
    this.set({ download: null });
    if (this.state.armed.includes("portal")) {
      this.disarm("portal");
      this.set({ view: "down" });
      for (let attempt = 1; attempt < 3; attempt++) {
        const seconds = 2 ** attempt;
        this.log("down", { seconds }, "warn");
        this.set({ say: { key: "down", values: { attempt, seconds } } });
        await this.wait(seconds * 650);
        this.log("retry", { attempt: attempt + 1 });
      }
      this.log("up", undefined, "ok");
      this.set({ say: { key: "up" } });
      this.recovered++;
      await this.wait(300);
    }
    if (!this.logged) {
      this.set({ view: "login", user: "", pass: "" });
      this.log("login");
      await this.wait(450);
      await this.type("user", "robo.faturas");
      await this.type("pass", "•".repeat(12));
      await this.click("enter");
      this.logged = true;
    }
    this.set({ view: "list" });
    await this.wait(420);
    await this.click("download");
    for (let part = 0; part <= 8; part++) {
      this.set({ download: part / 8 });
      await this.wait(65);
    }
    this.log("downloaded", { name: bill.name });
  }

  /** Lê a fatura e confere com o pedido. Se não bater, não lança. */
  private async check(id: number) {
    const now = () => this.state.bills.find((bill) => bill.id === id)!;
    this.set({ read: [], differs: false });
    this.show("paper");
    await this.wait(520);
    for (const field of ["cnpj", "number", "due", "amount"] as const) {
      await this.look();
      if (field === "amount" && this.state.armed.includes("value") && !now().approved) {
        this.disarm("value");
        this.change(id, { amount: WRONG });
      }
      this.set({ read: [...this.state.read, field] });
      await this.wait(250);
    }
    await this.wait(300);
    const { asked, amount, approved } = now();
    if (asked === amount || approved) {
      this.log(approved ? "approved" : "same");
      return true;
    }
    const values = { asked: money(asked), amount: money(amount) };
    this.log("differs", values, "warn");
    this.recovered++;
    this.change(id, { state: "person" });
    this.set({ differs: true, rule: "value", say: { key: "differs", values } });
    await this.wait(1700);
    return false;
  }

  private async enter(bill: Bill) {
    this.set({ form: {}, foot: "ready" });
    this.show("erp");
    await this.wait(480);
    if (bill.unsure) {
      this.set({ foot: "searching" });
      await this.wait(900);
      this.set({ foot: bill.saved ? "found" : "missing" });
      this.log(bill.saved ? "found" : "missing", { number: bill.number }, bill.saved ? "ok" : undefined);
      if (bill.saved) return this.wait(900);
    }
    for (const field of FIELDS) await this.type(field, bill[field]);
    await this.click("save");
    this.change(bill.id, { saved: true });
    this.set({ foot: "saved" });
    await this.wait(750);
    this.log("saved", { number: bill.number }, "ok");
  }

  private async restart({ id, name, step }: Bill) {
    this.set({ power: "off", popup: false, typing: null, pressed: null, rule: "kill" });
    await this.wait(1300);
    this.set({ power: "starting" });
    await this.wait(1200);
    this.set({ power: "resuming" });
    await this.wait(1300);
    this.logged = false;
    this.recovered++;
    this.change(id, { unsure: step === 2 });
    this.disarm("kill");
    this.log("resumed", { step }, "warn");
    this.set({ power: "on", say: { key: "resumed", values: { step, name } } });
  }

  private finish() {
    const count = (state: Bill["state"]) => this.state.bills.filter((bill) => bill.state === state).length;
    const values = { done: count("done"), waiting: count("person") };
    this.log("end");
    this.set({ status: "done", running: false, say: { key: values.waiting ? "end.waiting" : this.recovered ? "end.saved" : "end.clean", values } });
  }
}
