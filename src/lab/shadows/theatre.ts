import { createLoop, grain, onSize } from "../loop";
import { AT_EASE, BODY, drawBeast, type Act } from "./beasts";
import { createBirth } from "./birth";
import { createFlame, DEPTH, HOME, landed, lifted, throwOf, type Flame } from "./candle";
import { driveByHand, driveOf } from "./drive";
import { drawGuide } from "./guide";
import { DUO, handFor, handsFor, RARE, SOLO, type Beast, type Spot } from "./hands";
import { createPetals, drawSprout } from "./leaves";
import { CALM, type Mood, type Scene } from "./mood";
import { createParade, type Parade } from "./parade";
import { choose, createHold, duoScores, fitOf, isDuo, readHand, soloScores, type Hold, type Reading } from "./poses";
import { drawGlowing, drawProp } from "./props";
import { drawCraters, drawLights, drawSet, drawWaves, LOOKS, placesOf, type Frame } from "./sets";
import { drawHand, PLAIN, type Girth } from "./silhouette";
import { createTracker, nearOf, type Seen } from "./steady";
import { createTale, type Prop, type Tale } from "./tales";
import { createTroupe, type Actor, type Palm } from "./troupe";
import type { Tune } from "./tune";
import { TUNING } from "./tuning";
import { createWall, type LayerId, type Throw } from "./wall";
import { drawCandle, standOf } from "./wick";

/** Os bichos que a tela anuncia. O raro fica de fora: ele se descobre. */
export const KNOWN: readonly Beast[] = [...SOLO, ...DUO];
/** Segundos da passagem de mão para bicho. */
const MELT = 0.72;
/** Quanto um toque rápido segura o bicho antes de soltar, e quanto um botão espera por quem não faz mais nada. */
const TAP = 1.4;
const WAIT = 9;
const STORIES = 3;

type Options = {
  tone: "light" | "dark";
  still: boolean;
  scene: Scene;
  /** Com história, ou livre. */
  story: boolean;
  sounds: Tune;
  /** O lugar onde se pega a vela: anda junto com ela. */
  grip: HTMLElement | null;
  onBorn(beast: Beast, found: number): void;
  /** Quem está na mão agora. */
  onHold(beast: Beast | null): void;
  /** A história virou uma página: serve a quem ouve a tela. */
  onTurn(scene: Scene, turn: number): void;
  /** O bicho que a cena espera. */
  onHint(beast: Beast | null): void;
  /** A vela se apagou: no fim de uma história ou depois do desfile. */
  onEnd(how: "story" | "parade"): void;
};
/** Uma mão na parede, venha da câmera ou do desenho. `x` e `y` são do meio da palma, no papel. */
type View = { id: number; shape: readonly Spot[]; x: number; y: number; vx: number; vy: number; size: number; near: number; girth: Girth; show: number; gone: boolean; reading: Reading; bloom: number; odd: number; still: number; petting: boolean; /** Quanto a mão vem alisando: parada, é pose, e não carinho. */ stroke: number; pinching: number };
/** Um bicho que ainda é a mão. */
type Held = { beast: Beast; slots: readonly number[]; age: number; birth: ReturnType<typeof createBirth> | null; from: Spot; start: Spot; face: 1 | -1; turn: number; size: number; act: Act; born: Reading[]; said: number; opened: boolean; lean: number };
type Look = { size: number; turn: number };

const clamp = (value: number, from = 0, to = 1) => Math.max(from, Math.min(to, value));
const toward = (pace: number, seconds: number) => 1 - Math.exp(-pace * seconds);
const layer = (host: HTMLElement, name: string) => {
  const canvas = document.createElement("canvas");
  canvas.className = name;
  host.append(canvas);
  return canvas;
};
const sheet = () => {
  const canvas = document.createElement("canvas");
  return { canvas, paint: canvas.getContext("2d")! };
};
const newView = (id: number, shape: readonly Spot[], x: number, y: number): View => ({ id, shape, x, y, vx: 0, vy: 0, size: 1, near: 0.35, girth: PLAIN, show: 0, gone: false, reading: readHand(shape), bloom: 0, odd: 0, still: 0, petting: false, stroke: 0, pinching: 0 });

export function mountTheatre(host: HTMLElement, { tone: firstTone, still, scene: firstScene, story: firstStory, sounds, grip, onBorn, onHold, onTurn, onHint, onEnd }: Options) {
  let [tone, scene, story] = [firstTone, firstScene, firstStory];
  const canvas = layer(host, "lab-shadows-wall");
  const candle = { canvas: layer(host, "lab-shadows-candle"), wide: 300, tall: 100 };
  const wick = candle.canvas.getContext("2d")!;
  const wall = createWall(canvas);
  const sheets = { far: sheet(), mid: sheet(), front: sheet(), crew: sheet(), hands: sheet(), glow: sheet() };

  let [width, height, ratio, ground, scale, palm, dock] = [1, 1, 1, 1, 1, 1, 0];
  let level = 0;
  let frame: Frame = { width, height, ground, scale };
  let painted = "";
  const units = () => {
    const { nest, moon, shore, chimney } = placesOf(frame);
    const of = ({ x, y }: Spot) => ({ x: x / scale, y: (ground - y) / scale });
    return { width: width / scale, nest: of(nest), moon: of(moon), shore: shore / scale, chimney: of(chimney) };
  };
  const perches = () => {
    const { nest, lighthouse, chimney } = placesOf(frame);
    const of = (x: number, y: number) => ({ x: x / scale, y: (ground - y) / scale });
    return { forest: [of(nest.x - 30 * scale, nest.y + 4 * scale)], sea: [of(lighthouse.x, lighthouse.y - 20 * scale)], roofs: [of(chimney.x, chimney.y)] }[scene];
  };
  const measure = () => {
    const narrow = width < 900;
    // Em tela estreita os botões cobrem o pé do palco: o chão sobe para cima deles.
    const shelf = Math.max(54, height * 0.07);
    ground = Math.round(narrow ? clamp(height * (1 - dock) - shelf, height * 0.4, height * 0.8) : height * 0.79);
    scale = Math.min(ground / 530, width / 500);
    palm = Math.min(ground * 0.18, width * 0.2);
    frame = { width, height, ground, scale };
    const fine = level > 2 ? Math.min(1, ratio) * 0.6 * grain() : ratio;
    wall.size(width, height, ground, fine);
    for (const name of ["far", "mid", "front"] as const) [sheets[name].canvas.width, sheets[name].canvas.height] = [Math.round(width * Math.min(1, fine)), Math.round(height * Math.min(1, fine))];
    for (const name of ["crew", "hands"] as const) [sheets[name].canvas.width, sheets[name].canvas.height] = [Math.round(width * fine), Math.round(height * fine)];
    [sheets.glow.canvas.width, sheets.glow.canvas.height] = [Math.round(width / 2), Math.round(height / 2)];
    const base = narrow ? height * (1 - dock) : height;
    candle.tall = narrow ? (base - ground) * 1.5 : height * 0.3;
    candle.wide = Math.min(300, candle.tall * 1.5);
    const sharp = Math.min(devicePixelRatio, 2);
    [candle.canvas.width, candle.canvas.height] = [Math.round(candle.wide * sharp), Math.round(candle.tall * sharp)];
    Object.assign(candle.canvas.style, { width: `${candle.wide}px`, height: `${candle.tall}px` });
    wick.setTransform(sharp, 0, 0, sharp, 0, 0);
    painted = "";
  };
  const recolour = () => {
    const { tone: light, papers } = LOOKS[scene][tone];
    wall.paint(light, papers);
  };
  recolour();
  const stopSizing = onSize(host, (nextWidth, nextHeight) => {
    [width, height, ratio] = [nextWidth, nextHeight, Math.min(devicePixelRatio, 1.5)];
    measure();
  });

  const flame = createFlame();
  /** Onde a vela está e para onde vai: um dedo, o teclado ou o celular de alguém a leva. */
  const light: Flame & { to: Flame; away: boolean } = { ...HOME, to: { ...HOME }, away: false };
  const troupe = createTroupe();
  let tale: Tale | null = null;
  const free: Mood = { ...CALM };
  const looks = new Map<number, Look>();
  const petals = createPetals();
  const tail: Prop = { kind: "tail", x: 0, y: 0, face: 1, show: 0, turn: 0, part: 0, act: { ...AT_EASE } };
  let tailClock = 34;

  const tracker = createTracker();
  const views: (View | null)[] = [null, null];
  const holds: [Hold, Hold] = [createHold(), createHold()];
  const pair = createHold();
  const held: (Held | null)[] = [null, null];
  const touch = matchMedia("(pointer: coarse)").matches;
  let camera = false;
  let tall = 0.56;
  let readAt = 0;

  /** A mão desenhada, de quem usa cursor, toque ou teclado. */
  const puppet = { x: 0.42, y: 0.5, asked: null as Beast | null, queue: [] as Beast[], near: 0.35, until: 0, squeeze: 0, squeezing: false, pressed: false, food: 0, moved: -9, freed: -9, demo: 1.1 };
  /** O bicho que a parede ensina: o que a história pede, o que a pessoa escolheu ou o próximo que falta. */
  let wanted: Beast | null = null;
  const guide = { beast: null as Beast | null, show: 0 };

  const found = new Set<Beast>();
  const told = new Set<Scene>();
  let act: "play" | "wait" | "parade" | "dark" = "play";
  let how: "story" | "parade" = "story";
  let parade: Parade | null = null;
  let [time, clock, lit, dip, sprinkle, bornAt] = [0, 0, 0, 0, 0, -9];
  let turning: (() => void) | null = null;
  let page = -1;
  let hinted: Beast | null = null;
  /** A cópia da parede que vai para a imagem e para o vídeo: só até a prateleira, sem o pé da tela. */
  let reel: { canvas: HTMLCanvasElement; paint: CanvasRenderingContext2D } | null = null;

  const mood = () => tale?.mood ?? free;
  /** A borda da sombra se mede pelo lado curto da parede: em tela em pé, a altura a deixaria macia demais. */
  const sharpness = () => Math.min(height, ground * 1.25, width * 1.1);
  const throws = {} as Record<LayerId, Throw>;
  const aimLight = (power: number) => {
    const at = { x: light.x + (still ? 0 : flame.sway * 0.022), y: light.y + (still ? 0 : (flame.tall - 1) * 0.1), near: light.near };
    for (const name of ["far", "mid", "cast", "front"] as const) throws[name] = throwOf(at, DEPTH[name], { height: sharpness(), strength: { far: 0.75, mid: 0.9, cast: 0.95, front: level > 0 ? 0 : width < 700 ? 0.34 : 0.8 }[name] });
    (["left", "right"] as const).forEach((name, slot) => {
      const view = views[slot];
      const near = view?.near ?? 0.35;
      const melt = Math.max(camera ? holds[slot].part : 0, pair.part) * 0.004;
      const { crisp, soft } = TUNING.depth;
      throws[name] = throwOf(at, DEPTH[name] * (0.6 + near * 0.8), { height: sharpness(), blur: crisp + (soft - crisp) * near ** 1.5 + melt, strength: 0.95 * (view?.show ?? 0) });
    });
    return { x: width / 2 + light.x * width * 0.4, y: ground * 0.52 - light.y * ground * 0.24, reach: Math.max(ground * 0.8, Math.min(width * 0.55, ground * 1.3)) * (1 + (light.near - 0.35) * 0.25), power };
  };
  /** Onde a sombra de um ponto cai para os bichos, na medida deles. A mão está mais longe da parede do que eles. */
  const toCrew = (slot: number, x: number, y: number) => {
    const fallen = landed(throws[slot ? "right" : "left"], x, y, ground);
    const spot = lifted(throws.cast, fallen.x, fallen.y, ground);
    return { x: spot.x / scale, y: (ground - spot.y) / scale };
  };
  const spotsOf = (view: View) => view.shape.map(({ x, y }) => ({ x: view.x + x * palm * view.size, y: view.y + y * palm * view.size }));

  const look = (one: Actor) => {
    const known = looks.get(one.id) ?? { size: 1, turn: one.face };
    looks.set(one.id, known);
    return known;
  };
  const release = (slot: number) => {
    const one = held[slot];
    if (!one) return;
    held[slot] = null;
    const spot = { x: one.from.x / scale, y: (ground - one.from.y) / scale };
    const actor = troupe.add(one.beast, clamp(spot.x, 20, width / scale - 20), spot.y, one.face, { ...one.act, eye: 1 });
    looks.set(actor.id, { size: one.size, turn: one.turn });
    puppet.asked = null;
    puppet.until = 0;
    puppet.freed = time;
    onHold(null);
  };
  const birth = (beast: Beast, slots: readonly number[]) => {
    const hands = slots.map((slot) => views[slot]!).filter(Boolean);
    if (!hands.length) return;
    // Duas mãos tomam o lugar do que cada uma era sozinha.
    for (const slot of slots) if (held[slot]) release(slot);
    const middle = { x: hands.reduce((sum, { x }) => sum + x, 0) / hands.length, y: hands.reduce((sum, { y }) => sum + y, 0) / hands.length };
    const size = hands.reduce((sum, { size: one }) => sum + one, 0) / hands.length;
    const aim = hands.length === 1 ? hands[0].reading.lean : 0;
    const face: 1 | -1 = beast === "dog" || beast === "giraffe" ? (Math.abs(aim) > 12 ? (aim > 0 ? 1 : -1) : middle.x < width / 2 ? 1 : -1) : beast === "snail" && hands.length > 1 ? (hands[0].x < hands[1].x === hands[0].reading.up[0] > hands[1].reading.up[0] ? -1 : 1) : beast === "whale" ? 1 : middle.x < width / 2 ? 1 : -1;
    const start: Act = { ...AT_EASE, air: 1, eye: 0, ...(beast === "turtle" ? { a: 0.6 } : {}) };
    const y = Math.min(ground + 1.5, middle.y + BODY[beast].tall * 0.5 * scale * size);
    const stand = { beast, x: middle.x, y, scale: scale * size, face, lean: 0, act: start };
    held[slots[0]] = { beast, slots, age: 0, birth: still ? null : createBirth(hands.map((view) => ({ spots: spotsOf(view), palm: palm * view.size, girth: view.girth, arm: 8 })), stand, height), from: { x: middle.x, y }, start: { x: middle.x, y }, face, turn: face, size, act: start, born: hands.map(({ reading }) => reading), said: time, opened: true, lean: 0 };
    for (const view of hands) {
      if (view.bloom > 0.4) petals.shed(spotsOf(view), palm * view.size, [...view.reading.up, view.reading.thumb]);
      view.bloom = view.odd = 0;
    }
    bornAt = time;
    if (beast === wanted) wanted = null;
    found.add(beast);
    sounds.born(beast);
    onBorn(beast, found.size);
    onHold(beast);
  };

  /** Troca de noite sem corte: a vela quase se apaga, o cenário muda no escuro e ela volta. */
  const change = (then: () => void) => {
    turning = then;
    dip = 0.5;
  };
  const begin = () => {
    for (const one of troupe.actors) if (one.cast) troupe.release(one);
    tale = story ? createTale(scene, troupe, units) : null;
    page = -1;
    Object.assign(free, CALM);
    sounds.scene(scene);
    recolour();
    painted = "";
  };
  begin();
  const finish = (kind: "story" | "parade") => {
    how = kind;
    for (const slot of [0, 1]) release(slot);
    for (const one of [pair, ...holds]) one.drop();
    puppet.asked = null;
    puppet.queue = [];
  };
  const missing = () => KNOWN.find((beast) => !found.has(beast)) ?? null;

  const puppetStep = (seconds: number) => {
    if (puppet.demo > 0 && act === "play" && !puppet.asked) {
      puppet.demo -= seconds;
      if (puppet.demo <= 0) [puppet.asked, puppet.until] = ["rabbit", time + 3];
    }
    const now = views[0]?.id === -1 ? views[0] : (views[0] = newView(-1, handFor("rest"), puppet.x * width, puppet.y * ground));
    const duo = puppet.asked && isDuo(puppet.asked);
    const shapes = puppet.food > time ? [handFor("pinch")] : puppet.asked ? handsFor(puppet.asked) : [handFor("rest")];
    const size = TUNING.depth.small + (TUNING.depth.large - TUNING.depth.small) * puppet.near;
    const place = lifted(throws.left ?? { shear: 0, tall: 1, shift: 0, blur: 0, strength: 1 }, puppet.x * width, puppet.y * ground, ground);
    const settle = (view: View, shape: readonly Spot[], x: number, y: number, shown: boolean) => {
      const [fast, bend] = [toward(15, seconds), toward(13, seconds)];
      const before = { x: view.x, y: view.y };
      view.x += (x - view.x) * fast;
      view.y += (y - view.y) * fast;
      view.vx += ((view.x - before.x) / Math.max(0.001, seconds) - view.vx) * toward(18, seconds);
      view.vy += ((view.y - before.y) / Math.max(0.001, seconds) - view.vy) * toward(18, seconds);
      view.near += (puppet.near - view.near) * toward(8, seconds);
      view.size += (size - view.size) * toward(8, seconds);
      view.shape = view.shape.map((spot, at) => ({ x: spot.x + (shape[at].x - spot.x) * bend, y: spot.y + (shape[at].y - spot.y) * bend }));
      view.reading = { ...readHand(view.shape), heart: { x: view.x, y: view.y }, palm: palm * view.size };
      view.show += ((shown ? 1 : 0) - view.show) * toward(shown ? 7 : 20, seconds);
    };
    // Quem para de mexer deixa a cena livre: a mão floresce, perde as pétalas e sai. No toque, ela só existe com o dedo na tela.
    const idle = time - Math.max(puppet.moved, puppet.freed);
    const here = puppet.demo > 0 || puppet.pressed || puppet.asked || puppet.food > time || (time > puppet.freed + 0.5 && puppet.moved > puppet.freed && idle < (touch ? 1.2 : 8));
    const shown = act === "play" && !held[0] && !!here;
    settle(now, shapes[0], place.x, place.y, shown);
    if (duo && !views[1]) {
      // A segunda mão chega pelo lado e encontra a primeira.
      views[1] = newView(-2, shapes[1].map(({ x, y }) => ({ x: x + 3.2, y: y + 1.6 })), now.x, now.y);
      views[1].size = now.size;
    }
    if (views[1]) {
      settle(views[1], shapes[1] ?? views[1].shape, place.x, place.y, shown && !!duo);
      if (!duo && views[1].show < 0.02) views[1] = null;
    }
    puppet.squeeze += ((puppet.squeezing ? 1 : 0) - puppet.squeeze) * toward(16, seconds);

    if (act !== "play" || turning) return;
    if (!held[0]) {
      const { born } = holds[0].tick(puppet.asked, puppet.asked ? { [puppet.asked]: 1 } : {}, seconds * 1.4);
      if (born) birth(born, isDuo(born) && views[1] ? [0, 1] : [0]);
    }
    // Quem escolheu outro com este ainda nascendo não perde o pedido.
    if (held[0] && puppet.queue.length && held[0].age > MELT + 0.15) {
      const next = puppet.queue.shift()!;
      letGo();
      puppet.asked = next;
      puppet.until = time + WAIT;
    }
    if (held[0] && !puppet.pressed && puppet.until && time > puppet.until) letGo();
  };
  const letGo = () => {
    holds[0].drop();
    pair.drop();
    release(0);
    release(1);
  };

  const cameraStep = (seconds: number) => {
    const now = performance.now() / 1000;
    // Em aparelho lento as leituras demoram: a mão só some quando uma leitura nova chega sem ela, ou depois de muito silêncio.
    for (const id of tracker.sweep(now - readAt > 2.5 ? now : Math.min(now, readAt))) {
      const slot = views.findIndex((view) => view?.id === id);
      if (slot >= 0) views[slot]!.gone = true;
    }
    const hands = tracker.hands;
    // Perto uma da outra, a distância entre as mãos se mede em palmos, como na vida. Longe, pela tela.
    const near2 = hands.length === 2 ? 1 - clamp((Math.hypot(hands[0].heart.x - hands[1].heart.x, hands[0].heart.y - hands[1].heart.y) / ((hands[0].palm + hands[1].palm) / 2) - 4) / 2) : 0;
    const spot = ({ x, y }: Spot) => ({ x: width * (0.5 + (x - 0.5) * 1.22), y: ground * clamp(0.02 + (y / tall) * 1.02, -0.2, 1.2) });
    for (const hand of hands) {
      let slot = views.findIndex((view) => view?.id === hand.id);
      if (slot < 0) {
        slot = views.findIndex((view) => !view || view.id < 0 || view.gone);
        if (slot < 0) continue;
        if (held[slot]) release(slot);
        holds[slot].drop();
        const at = spot(hand.heart);
        views[slot] = newView(hand.id, hand.shape, at.x, at.y);
        views[slot]!.near = nearOf(hand.palm / Math.max(1, tall));
      }
      const view = views[slot]!;
      view.gone = false;
      let goal = spot(hand.heart);
      if (near2 > 0) {
        const other = hands.find((one) => one !== hand)!;
        const middle = spot({ x: (hand.heart.x + other.heart.x) / 2, y: (hand.heart.y + other.heart.y) / 2 });
        const real = (palm * view.size * 2) / (hand.palm + other.palm);
        goal = { x: goal.x + (middle.x + ((hand.heart.x - other.heart.x) / 2) * real - goal.x) * near2, y: goal.y + (middle.y + ((hand.heart.y - other.heart.y) / 2) * real - goal.y) * near2 };
      }
      const [fast, before] = [toward(26, seconds), { x: view.x, y: view.y }];
      view.x += (goal.x - view.x) * fast;
      view.y += (goal.y - view.y) * fast;
      view.vx += ((view.x - before.x) / Math.max(0.001, seconds) - view.vx) * toward(12, seconds);
      view.vy += ((view.y - before.y) / Math.max(0.001, seconds) - view.vy) * toward(12, seconds);
      view.near += (nearOf(hand.palm / Math.max(1, tall)) - view.near) * toward(6, seconds);
      const { small, large } = TUNING.depth;
      view.size = small + (large - small) * view.near;
      view.girth = hand.girth;
      view.reading = hand.reading;
      view.shape = view.shape.map((one, at) => ({ x: one.x + (hand.shape[at].x - one.x) * toward(30, seconds), y: one.y + (hand.shape[at].y - one.y) * toward(30, seconds) }));
    }
    views.forEach((view, slot) => {
      if (!view) return;
      if (view.id < 0) view.gone = true;
      const busy = held.some((one) => one?.slots.includes(slot));
      const shown = act === "play" && !view.gone && !busy;
      view.show += ((shown ? 1 : 0) - view.show) * toward(shown ? 9 : busy ? 40 : 7, seconds);
      if (!view.gone) return;
      if (view.bloom > 0.4) petals.shed(spotsOf(view), palm * view.size, [...view.reading.up, view.reading.thumb]);
      view.bloom = 0;
      holds[slot].drop();
      if (held.some((one) => one?.slots.includes(slot))) {
        pair.drop();
        for (const other of [0, 1]) if (held[other]?.slots.includes(slot)) release(other);
      }
      if (view.show < 0.02) views[slot] = null;
    });
    if (act !== "play" || turning) return;

    const live = views.map((view) => (view && !view.gone ? view : null));
    const scores = live.map((view) => (view ? soloScores(view.reading) : {}));
    const both = live[0] && live[1] ? duoScores(live[0].reading, live[1].reading) : {};
    const two = choose(both);
    const wasPair = pair.kept;
    const one = pair.tick(two.beast, both, seconds);
    if (one.born) {
      for (const hold of holds) hold.drop();
      birth(one.born, [0, 1]);
    }
    if (one.freed && wasPair) release(0);
    live.forEach((view, slot) => {
      if (!view) return;
      const { reading } = view;
      const hold = holds[slot];
      const fist = reading.up[0] + reading.up[1] + reading.up[2] + reading.up[3] < 0.9;
      const offers = !hold.kept && !pair.kept && reading.pinch > 0.72 && (reading.up[1] + reading.up[2] + reading.up[3]) / 3 > 0.5;
      view.pinching = clamp(view.pinching + (offers ? seconds * 5 : -seconds * 4));
      if (pair.kept || (pair.pose && !hold.kept)) return void (pair.kept || hold.tick(null, {}, seconds));
      const guess = choose(scores[slot]);
      // Mão aberta em cima de um bicho é carinho, e não outro bicho.
      const calm = view.petting && (guess.beast === "bird" || guess.beast === "dog" || !guess.beast);
      const told = hold.tick(view.pinching > 0.5 || (calm && !hold.kept) ? null : guess.beast, scores[slot], seconds);
      if (told.born) birth(told.born, [slot]);
      if (told.freed) release(slot);
      // Nada conhecido, mas firme: os dedos brotam.
      const strange = !hold.kept && !hold.pose && !calm && !fist && view.pinching < 0.2 && Math.hypot(view.vx, view.vy) < width * 0.5;
      view.odd = strange ? view.odd + seconds : Math.max(0, view.odd - seconds * 3);
      grow(view, view.odd > TUNING.pose.sprout, seconds);
    });
  };
  const grow = (view: View, on: boolean, seconds: number) => {
    const before = view.bloom;
    view.bloom = clamp(view.bloom + (on ? seconds / 2.2 : -seconds * 3));
    if (before < 0.02 && view.bloom >= 0.02 && on) sounds.bloom();
    if (!on && before > 0.5 && view.bloom <= 0.5) petals.shed(spotsOf(view), palm * view.size, [...view.reading.up, view.reading.thumb]);
  };

  const heldStep = (one: Held, seconds: number) => {
    const hands = one.slots.map((slot) => views[slot]).filter((view) => view !== null);
    if (!hands.length) return;
    one.age += seconds;
    const middle = { x: hands.reduce((sum, { x }) => sum + x, 0) / hands.length, y: hands.reduce((sum, { y }) => sum + y, 0) / hands.length };
    const [vx, vy] = [hands[0].vx, hands[0].vy];
    const size = hands.reduce((sum, { size: each }) => sum + each, 0) / hands.length;
    one.size += (size - one.size) * toward(6, seconds);
    const goal = { x: middle.x, y: Math.min(ground + 1.5, middle.y + BODY[one.beast].tall * 0.5 * scale * one.size) };
    one.from.x += (goal.x - one.from.x) * toward(40, seconds);
    one.from.y += (goal.y - one.from.y) * toward(40, seconds);
    if (one.age < MELT) return;
    one.birth = null;
    if (Math.abs(vx) > width * 0.16 && one.beast !== "crab" && one.beast !== "owl") one.face = vx > 0 ? 1 : -1;
    one.turn += (one.face - one.turn) * toward(13, seconds);
    const drive = camera && hands[0].id >= 0 ? driveOf(one.beast, hands.map(({ reading }) => reading), one.born) : driveByHand(one.beast, time, { x: vx / scale, y: vy / scale }, puppet.squeeze);
    const want: Partial<Act> = { ...AT_EASE, air: one.from.y < ground - 4 ? 1 : 0, ...drive };
    const into = clamp((one.age - MELT) / 0.5);
    for (const key of ["low", "head", "open", "a", "b", "air", "wag"] as const) one.act[key] += (want[key]! - one.act[key]) * toward(key === "open" ? 22 : 16, seconds) * (0.35 + into * 0.65);
    one.act.eye = (time + 1) % 4.1 < 0.13 && into >= 1 ? 0.1 : into;
    one.act.time = time;
    // No chão, andar com a mão é andar com as patas.
    const stride = one.act.air < 0.5 ? Math.abs(vx) : Math.hypot(vx, vy) * 0.25 + 40;
    one.act.step += ((stride * seconds) / (100 * scale)) * BODY[one.beast].steps * Math.PI * 2;
    const lean = camera && hands.length === 1 ? ((hands[0].reading.lean - one.born[0].lean) * one.face * Math.PI) / 360 : clamp((vy / scale) / 2400, -0.3, 0.3);
    one.lean += (clamp(lean, -0.5, 0.5) * (one.act.air > 0.5 ? 1 : 0.4) - one.lean) * toward(9, seconds);
    // Abriu a boca, falou.
    if (one.act.open > 0.55 && !one.opened && time - one.said > 0.55) {
      sounds.voice(one.beast, 0.75);
      one.said = time;
    }
    one.opened = one.act.open > 0.35;
  };

  const palmsNow = (seconds: number): Palm[] => {
    const palms: Palm[] = [];
    views.forEach((view, slot) => {
      if (!view || view.gone || act !== "play") return;
      const speed = Math.hypot(view.vx, view.vy) / scale;
      view.still = speed < 70 ? view.still + seconds : 0;
      const one = held.find((other) => other?.slots.includes(slot));
      // A mão desenhada, parada no canto, não é um carinho.
      if (!camera && !one && !puppet.pressed && time - puppet.moved > 2.4 && puppet.food < time) return void (view.petting = false);
      const spot = toCrew(slot, view.x, view.y);
      palms.push({ ...spot, speed, kind: one ? "beast" : view.pinching > 0.5 || puppet.food > time ? "pinch" : "open", still: view.still });
      view.stroke += ((speed > 55 && speed < 420 ? 1 : 0) - view.stroke) * toward(2.2, seconds);
      view.petting = !one && (view.stroke > 0.4 || !camera) && troupe.actors.some((actor) => actor.mood === "pet" && Math.hypot(actor.x - spot.x, actor.y + BODY[actor.beast].tall * 0.55 - spot.y) < BODY[actor.beast].wide * 0.8 + 50);
      if (view.pinching > 0.5 || puppet.food > time) {
        sprinkle -= seconds;
        if (sprinkle <= 0) {
          sprinkle = 0.42;
          const tip = toCrew(slot, view.x + view.shape[8].x * palm * view.size, view.y + view.shape[8].y * palm * view.size);
          troupe.feed(tip.x + (Math.random() - 0.5) * 24, tip.y);
          sounds.crumb();
        }
      }
    });
    return palms;
  };

  const freeStep = (seconds: number) => {
    const many = found.size;
    // De tempos em tempos cai uma garoa, e quem está em cena procura abrigo.
    const wet = time % 74 > 56 && time % 74 < 70 ? 0.85 : 0;
    const goal: Mood = { rain: still ? 0 : wet, bloom: clamp(many / 5), moon: many >= 2 ? 1 : 0, tide: 0.34 + Math.sin(time * 0.07) * 0.2, lamp: many >= 3 ? 1 : 0.25, windows: clamp(0.15 + troupe.actors.length / 9), sparks: clamp(0.35 + many / 12) };
    for (const key of Object.keys(goal) as (keyof Mood)[]) free[key] += (goal[key] - free[key]) * toward(key === "rain" ? 0.9 : 0.6, seconds);
    if (scene !== "sea") return;
    tailClock -= seconds;
    if (tailClock < -7) tailClock = 46;
    const rises = Math.sin(clamp(-tailClock / 7) * Math.PI);
    Object.assign(tail, { x: units().shore + 130, show: tailClock < 0 ? clamp(rises * 2.4) : 0, y: -60 + rises * 62, turn: Math.sin(time * 0.9) * 0.12 });
  };
  const tails = () => (tale ? tale.props.find(({ kind, show }) => kind === "tail" && show > 0.3) : tail.show > 0.3 ? tail : null);

  const drawActor = (paint: CanvasRenderingContext2D, one: Actor, seconds: number) => {
    const shown = look(one);
    shown.size += (1 - shown.size) * toward(2.4, seconds);
    shown.turn += (one.face - shown.turn) * toward(13, seconds);
    drawTurned(paint, one.beast, one.x * scale, ground + 1.5 - one.y * scale, scale * shown.size, shown.turn, one.act);
  };
  /** O recorte gira para o outro lado como um boneco de papel: some de perfil e volta virado. */
  const drawTurned = (paint: CanvasRenderingContext2D, beast: Beast, x: number, y: number, size: number, turn: number, pose: Act, lean = 0, ink?: string) => {
    const face = turn >= 0 ? 1 : -1;
    const thin = Math.max(0.1, Math.min(1, Math.abs(turn)));
    if (thin > 0.985) return drawBeast(paint, beast, x, y, size, face, pose, lean, false, ink);
    paint.save();
    paint.translate(x, 0);
    paint.scale(thin, 1);
    drawBeast(paint, beast, 0, y, size, face, pose, lean, false, ink);
    paint.restore();
  };
  const scenery = () => {
    const now = mood();
    const key = [scene, width, height, ground, ...(["bloom", "tide", "windows"] as const).map((name) => Math.round(now[name] * 14))].join();
    if (key === painted) return;
    painted = key;
    for (const name of ["far", "mid", "front"] as const) {
      const { canvas: paper, paint } = sheets[name];
      paint.setTransform(1, 0, 0, 1, 0, 0);
      paint.clearRect(0, 0, paper.width, paper.height);
      paint.setTransform(paper.width / width, 0, 0, paper.height / height, 0, 0);
      drawSet(paint, scene, name, frame, now);
      wall.picture(name, paper);
    }
  };
  const copy = () => {
    const cut = Math.min(height, ground + Math.max(height * 0.06, Math.min(height - ground, width * 0.12)));
    const [wide, high] = [canvas.width, Math.round((canvas.height * cut) / height)];
    // O gravador pede medidas pares.
    const to = reel ?? (reel = (() => { const made = sheet(); [made.canvas.width, made.canvas.height] = [wide & ~1, high & ~1]; return made; })());
    to.paint.drawImage(canvas, 0, 0, wide, high, 0, 0, to.canvas.width, to.canvas.height);
    return to.canvas;
  };
  const clear = ({ canvas: paper, paint }: (typeof sheets)["crew"]) => {
    paint.setTransform(1, 0, 0, 1, 0, 0);
    paint.globalAlpha = 1;
    paint.globalCompositeOperation = "source-over";
    paint.clearRect(0, 0, paper.width, paper.height);
    paint.setTransform(paper.width / width, 0, 0, paper.height / height, 0, 0);
  };
  const render = (seconds: number) => {
    const now = mood();
    const props = [...(tale?.props ?? []), ...(tail.show > 0.01 && !tale ? [tail] : [])];
    scenery();

    const { crew, hands, glow } = sheets;
    clear(crew);
    const { paint } = crew;
    const small = (prop: Prop) => prop.kind === "chick" || prop.kind === "kitten" || prop.kind === "baby";
    const at = (prop: Prop) => [prop.x * scale, ground + 1.5 - prop.y * scale, scale] as const;
    for (const prop of props) if (!small(prop)) drawProp(paint, prop, ...at(prop));
    if (act !== "parade") for (const one of [...troupe.actors].sort((a, b) => BODY[b.beast].tall - BODY[a.beast].tall)) drawActor(paint, one, seconds);
    for (const prop of props) if (small(prop)) drawProp(paint, prop, ...at(prop));
    if (act === "parade") parade?.draw(paint, clock, time, ground, scale, found.has(RARE));
    paint.fillStyle = "#000";
    for (const { id, x, fall, left } of troupe.crumbs)
      for (const [dx, dy, r] of [[-4, 0, 2.6], [2, -1, 3.2], [7, 0, 2.2], [1, -4, 2]]) {
        paint.beginPath();
        paint.ellipse((x + dx * (1 + Math.sin(id) * 0.3)) * scale, ground - (fall - dy) * scale - 1, r * scale * clamp(left * 2), r * scale * 0.8 * clamp(left * 2), id, 0, 7);
        paint.fill();
      }
    petals.draw(paint, seconds, ground, palm);
    if (scene === "sea") drawWaves(paint, frame, now, still ? 2 : time);
    wall.picture("crew", crew.canvas);

    clear(hands);
    const ink = hands.paint;
    ink.globalCompositeOperation = "lighter";
    if (guide.beast) {
      const close = views.reduce((best, view) => (view && !view.gone ? Math.max(best, 1 - Math.hypot(view.x - guideAt().x, view.y - guideAt().y) / (width * 0.4)) : best), 0);
      drawGuide(ink, guide.beast, guideAt(), palm * 1.12, guide.show * (0.42 + clamp(close) * 0.5), fitsNow());
    }
    ink.fillStyle = "#00f";
    const moons = [...(now.moon > 0.01 ? [{ ...placesOf(frame).moon, y: placesOf(frame).moon.y + (1 - now.moon) * ground * 0.55, part: Math.min(1, now.moon * 1.6), turn: 0 }] : []), ...props.filter(({ kind }) => kind === "moon").map((prop) => ({ x: prop.x * scale, y: ground + 1.5 - prop.y * scale, size: scale * 40, part: prop.show, turn: prop.turn }))];
    for (const { x, y, size, part, turn } of moons) {
      const spot = landed(throws.far, x, y, ground);
      drawCraters(ink, spot.x, spot.y, size, part, turn);
    }
    views.forEach((view, slot) => {
      if (!view || view.show < 0.004 || held.some((one) => one?.slots.includes(slot) && (one.birth || one.age > MELT))) return;
      ink.fillStyle = ink.strokeStyle = slot ? "#0f0" : "#f00";
      const spots = spotsOf(view);
      drawHand(ink, spots, palm * view.size, view.girth, 8);
      if (view.bloom > 0.01) drawSprout(ink, spots, palm * view.size, [...view.reading.up, view.reading.thumb], view.bloom, still ? 0 : time);
    });
    held.forEach((one, slot) => {
      if (!one) return;
      const paper = slot ? "#0f0" : "#f00";
      throws[slot ? "right" : "left"].strength = 0.95;
      ink.fillStyle = ink.strokeStyle = paper;
      if (one.birth) {
        const part = clamp(one.age / MELT);
        one.birth.draw(ink, part * part * (3 - 2 * part), one.from.x - one.start.x, one.from.y - one.start.y);
      } else if (still && one.age < MELT) {
        ink.globalAlpha = one.age / MELT;
        drawBeast(ink, one.beast, one.from.x, one.from.y, scale * one.size, one.face, one.act, 0, false, paper);
        ink.globalAlpha = 1;
      } else drawTurned(ink, one.beast, one.from.x, one.from.y, scale * one.size, one.turn, one.act, one.lean, paper);
    });
    wall.picture("hands", hands.canvas);

    if (level < 2 || Math.round(time * 60) % 3 === 0) {
      clear(glow);
      glow.paint.globalCompositeOperation = "lighter";
      drawLights(glow.paint, scene, frame, now, time, still);
      for (const prop of props) drawGlowing(glow.paint, prop, ...at(prop));
      wall.picture("glow", glow.canvas);
    }
    const lamp = aimedLamp;
    wall.draw({ throws, lamp, time: still ? 0 : time, rain: still ? now.rain * 0.4 : now.rain, lit, sway: still || level > 1 ? 0 : 1 });
    if (reel) copy();
  };
  let aimedLamp = { x: 1, y: 1, reach: 1, power: 1 };
  const guideAt = () => ({ x: width * (width < 700 ? 0.34 : 0.3), y: ground * 0.46 });
  const fitsNow = () => {
    const live = views.filter((view) => view && !view.gone) as View[];
    if (!guide.beast || !live.length || !camera) return [];
    if (!isDuo(guide.beast)) {
      const best = live.map(({ reading }) => fitOf(reading, guide.beast as (typeof SOLO)[number])).sort((a, b) => Math.min(...b) - Math.min(...a))[0];
      return [best];
    }
    const score = live.length > 1 ? (duoScores(live[0].reading, live[1].reading)[guide.beast] ?? 0) : 0;
    return [Array(4).fill(0.45 + score * 0.55), Array(4).fill(0.45 + score * 0.55)];
  };

  const loop = createLoop({
    levels: 4,
    onLevel(next) {
      level = next;
      // Primeiro some o cenário da frente, depois o que se mexe, e só no fim a nitidez.
      wall.taps(level > 2 ? 3 : level > 1 ? 5 : 8);
      if (level > 2) measure();
    },
    step(seconds) {
      time += seconds;
      clock += seconds;
      dip = Math.max(0, dip - seconds);
      if (turning && dip === 0 && lit < 0.3) {
        turning();
        turning = null;
      }
      const dark = act === "dark" || turning !== null;
      lit += ((dark ? 0 : 1) - lit) * toward(dark ? (act === "dark" ? 2.6 : 5) : 2.2, seconds);
      if (!dark) sounds.burn(seconds, time);

      const before = light.x;
      for (const key of ["x", "y", "near"] as const) light[key] += (light.to[key] - light[key]) * toward(light.away ? 14 : 9, seconds);
      flame.tick(seconds, clamp((light.x - before) / Math.max(0.001, seconds) / 3, -1, 1), still);
      aimedLamp = aimLight(still ? 1 : flame.power);

      if (camera) cameraStep(seconds);
      else {
        puppetStep(seconds);
        const view = views[0];
        if (view && !held[0]) grow(view, view.still > 3.4 && view.show > 0.6 && time - puppet.moved < 7.6 && !puppet.asked && act === "play" && puppet.demo <= 0 && puppet.food < time, seconds);
      }
      held.forEach((one) => one && heldStep(one, seconds));
      const palms = palmsNow(seconds);
      if (turning && !held[0] && !held[1]) palms.length = 0;
      if (views.some((view) => view && view.bloom > 0.85))
        for (const view of views) if (view && view.bloom > 0.85) palms.forEach((one) => (one.still = 0));

      const world = { palms, rain: mood().rain, night: 1, width: width / scale, perches: perches() };
      for (const { what, who, loud } of troupe.tick(seconds, world)) {
        if (what === "voice") sounds.voice(who.beast, loud * 0.8);
        else if (what === "step") sounds.step(loud, BODY[who.beast].tall > 160);
        else if (what === "land") sounds.land(loud);
        else if (what === "eat") sounds.chew();
        else if (what === "purr") sounds.purr();
        else if (what === "splash") sounds.cue("splash");
        else sounds.voice(what === "snip" ? "crab" : who.beast, 0.5);
      }
      for (const id of looks.keys()) if (!troupe.find(id)) looks.delete(id);

      if (act === "play" && !turning) {
        if (tale) {
          for (const cue of tale.tick(seconds, palms)) sounds.cue(cue);
          if (tale.scenes !== page) onTurn(scene, (page = tale.scenes));
          if (tale.ended) {
            told.add(scene);
            finish("story");
            [act, clock] = ["wait", 0];
          }
        } else {
          freeStep(seconds);
          if (KNOWN.every((beast) => found.has(beast)) && !puppet.asked && !held[0] && !held[1] && time - bornAt > 5) {
            finish("parade");
            [act, clock] = ["wait", 1.4];
          }
        }
      }
      if (act === "wait" && clock > 2) {
        // A terceira história também termina com todos em cena.
        if (how === "parade" || (told.size === STORIES && found.size > 2)) {
          parade = createParade(width / scale, still);
          sounds.feast(true);
          troupe.clear();
          [act, clock, how] = ["parade", 0, "parade"];
        } else blow();
      }
      if (act === "parade" && parade && clock > parade.long) blow();

      const hint = tale?.hint ?? null;
      if (hint !== hinted) onHint((hinted = hint));
      // Sem câmera, apertar já faz a pose: o contorno só ensina quem usa a própria mão.
      const next = camera && act === "play" && !held[0] && !held[1] && !turning ? (wanted ?? hint ?? missing()) : null;
      if (next !== guide.beast && guide.show < 0.04) guide.beast = next;
      guide.show += ((next && next === guide.beast && !views.some((view) => view?.petting) ? 1 : 0) - guide.show) * toward(next === guide.beast ? 2.2 : 7, seconds);

      sounds.cast(act === "parade" ? found : new Set([...troupe.actors.filter(({ mood: state }) => state !== "leave").map(({ beast }) => beast), ...held.flatMap((one) => (one ? [one.beast] : []))]));
      sounds.weather(mood().rain, scene === "sea" ? mood().tide : 0);

      render(seconds);
      const stand = standOf(light, width, width < 900 ? height * (1 - dock) : height);
      drawCandle(wick, candle.wide, candle.tall, { sway: still ? 0 : flame.sway, tall: still ? 1 : flame.tall, lit });
      candle.canvas.style.transform = `translate(${(stand.x - candle.wide / 2).toFixed(1)}px, ${(stand.y - candle.tall).toFixed(1)}px) scale(${stand.size.toFixed(3)})`;
      if (grip) grip.style.transform = `translate(${stand.x.toFixed(1)}px, ${(stand.y - candle.tall * 0.58 * stand.size).toFixed(1)}px)`;
      tell();
    },
  });
  loop.excuse(2500);
  const blow = () => {
    sounds.feast(false);
    sounds.snuff();
    [act, clock, parade] = ["dark", 0, null];
    onEnd(how);
  };
  /** O estado, para quem testa e para o painel de diagnóstico. */
  let said = "";
  const tell = () => {
    const now = JSON.stringify({ act, scene, held: held.flatMap((one) => (one ? [one.beast] : [])), cast: troupe.actors.length, hands: views.filter((view) => view && !view.gone && view.id > 0).length, bloom: views.some((view) => view && view.bloom > 0.5), part: tale?.scenes ?? -1, level, guide: guide.beast, lamp: Math.round(light.x * 10) / 10 });
    if (now !== said) host.dataset.theatre = said = now;
  };

  return {
    /** Para o raio X: os ossos já na parede, a vela e quem anda solto. Só lê; nada aqui muda a cena. */
    bones() {
      const hands = views.flatMap((view, slot) => {
        const one = held.find((what) => what?.slots.includes(slot));
        // Com o bicho na parede a mão some da cena, mas é ela que continua mandando nele.
        if (!view || (view.show < 0.3 && !one)) return [];
        const { up, thumb } = view.reading;
        const hold = camera ? holds[slot] : null;
        return [{ spots: spotsOf(view).map(({ x, y }) => landed(throws[slot ? "right" : "left"], x, y, ground)), open: [thumb, ...up], beast: one?.beast ?? hold?.pose ?? (camera ? null : puppet.asked), sure: one ? 1 : clamp(hold?.part ?? 0) }];
      });
      const beasts = troupe.actors.filter(({ cast }) => !cast).map((one) => {
        const spot = landed(throws.cast, one.x * scale, ground - one.y * scale, ground);
        return { x: spot.x, y: spot.y, wide: BODY[one.beast].wide * scale, tall: BODY[one.beast].tall * scale, beast: one.beast, mood: one.mood };
      });
      return { light: { x: width / 2 + light.x * width * 0.4, y: ground * 0.52 - light.y * ground * 0.24 }, hands, beasts };
    },
    get flame(): Flame {
      return { x: light.to.x, y: light.to.y, near: light.to.near };
    },
    paint(next: "light" | "dark") {
      tone = next;
      recolour();
    },
    /** Quanto do pé da tela os botões cobrem. */
    dock(part: number) {
      if (Math.abs(part - dock) < 0.004) return;
      dock = part;
      measure();
    },
    /** Leva a mão desenhada, em pixels da parede. */
    point(x: number, y: number) {
      if (camera) return;
      puppet.x = clamp(x / width, 0.04, 0.96);
      puppet.y = clamp(y / ground, 0.1, 1);
      puppet.moved = time;
      if (puppet.demo > 0) puppet.demo = Math.max(puppet.demo, 0.5);
    },
    nudge(x: number, y: number) {
      this.point((puppet.x + x) * width, (puppet.y + y) * ground);
      if (held[0]) puppet.until = Math.max(puppet.until, time + WAIT);
    },
    /** Apertou a parede. Em cima de um bicho é carinho; no vazio, a mão vira o próximo. Devolve se já havia um na mão. */
    press(x: number, y: number): "held" | "pet" | "made" | "none" {
      if (act !== "play") return "none";
      puppet.demo = 0;
      if (camera) {
        const spot = lifted(throws.cast, x, y, ground);
        troupe.feed(spot.x / scale, Math.max(0, (ground - spot.y) / scale));
        sounds.crumb();
        return "none";
      }
      this.point(x, y);
      puppet.pressed = true;
      if (held[0]) return "held";
      const spot = lifted(throws.cast, x, y, ground);
      const [cx, cy] = [spot.x / scale, (ground - spot.y) / scale];
      const near = troupe.actors.find((one) => !one.cast && Math.abs(one.x - cx) < BODY[one.beast].wide + 16 && cy > one.y - 14 && cy < one.y + BODY[one.beast].tall + 16);
      if (near) return sounds.voice(near.beast, 0.7), "pet";
      const fluke = tails();
      puppet.asked = fluke && Math.hypot(fluke.x - cx, 50 - cy) < 150 ? RARE : (wanted ?? tale?.hint ?? missing() ?? KNOWN[Math.floor(Math.random() * KNOWN.length)]);
      puppet.until = 0;
      return "made";
    },
    /** Soltou. Um toque curto deixa o bicho pronto sozinho; quem segurou solta na hora. */
    lift(quick: boolean, was: "held" | "pet" | "made" | "none") {
      puppet.pressed = false;
      if (was === "held") return letGo();
      if (was !== "made") return;
      if (quick || !held[0]) puppet.until = time + TAP;
      else letGo();
    },
    /** Um bicho escolhido pelo nome. Com a câmera ligada, a parede ensina a pose; sem mão à vista, ele nasce do mesmo jeito. */
    pose(beast?: Beast) {
      if (act !== "play") return;
      puppet.demo = 0;
      const next = beast ?? wanted ?? tale?.hint ?? missing() ?? "bird";
      if (camera) return void (wanted = next);
      if (puppet.asked && (!held[0] || held[0].age < MELT)) return void puppet.queue.push(next);
      if (held[0]) letGo();
      puppet.asked = next;
      puppet.until = time + WAIT;
    },
    letGo,
    /** Mexe a boca, a orelha ou a asa de quem está na mão. */
    squeeze(on: boolean) {
      puppet.squeezing = on;
      if (held[0]) puppet.until = Math.max(puppet.until, time + WAIT);
    },
    /** Mais perto ou mais longe da luz. */
    reach(by: number) {
      puppet.near = clamp(puppet.near + by);
      puppet.moved = time;
    },
    /** A mão vira uma pitada e solta migalhas. */
    feed() {
      if (act !== "play") return;
      puppet.demo = 0;
      if (camera) {
        for (const off of [-30, 0, 34]) troupe.feed(width / scale / 2 + off, 220 + off);
        return sounds.crumb();
      }
      if (held[0]) letGo();
      puppet.asked = null;
      puppet.food = time + 1.3;
      sprinkle = 0.25;
    },
    /** As mãos que a câmera viu: pontos, pontos em metros e larguras, com a imagem ainda sem espelhar. */
    see(groups: readonly (readonly (Spot & { z?: number })[])[], aspect: number) {
      tall = aspect;
      const seen: Seen[] = groups.map((group) => ({
        points: group.slice(0, 21).map(({ x, y }) => ({ x: 1 - x, y: y * aspect })),
        world: group.length > 41 ? group.slice(21, 42).map(({ x, y, z }) => ({ x: -x, y, z: z ?? 0 })) : undefined,
        girth: group.length > 47 ? group.slice(42, 48).map(({ x }) => x || null) : undefined,
      }));
      if (seen.length) puppet.demo = 0;
      readAt = performance.now() / 1000;
      tracker.see(seen, readAt);
    },
    watch(on: boolean) {
      if (on === camera) return;
      letGo();
      camera = on;
      tracker.clear();
      wanted = null;
      loop.excuse(2500);
      if (!on) views.fill(null);
    },
    light(next: Partial<Flame>, away = false) {
      light.away = away;
      Object.assign(light.to, { x: clamp(next.x ?? light.to.x, -1, 1), y: clamp(next.y ?? light.to.y, -1, 1), near: clamp(next.near ?? light.to.near) });
    },
    /** Muda de cenário, ou liga e desliga a história. */
    stage(next: Scene, withStory: boolean) {
      if (next === scene && withStory === story && act === "play") return;
      const wasDark = act === "dark";
      letGo();
      change(() => {
        [scene, story] = [next, withStory];
        [act, clock, bornAt] = ["play", 0, time];
        if (wasDark) troupe.clear();
        if (wasDark && how === "parade") {
          found.clear();
          told.clear();
        }
        begin();
      });
      if (wasDark) dip = 0;
      sounds.wake();
    },
    /** A parede sozinha, pronta para virar imagem: nem botões, nem vela, e nunca a câmera. */
    shot() {
      const filming = reel;
      reel = null;
      render(0);
      const picture = copy();
      reel = filming;
      return picture;
    },
    /** O quadro que o gravador filma, até `cut`. */
    roll() {
      reel = null;
      return copy();
    },
    cut: () => void (reel = null),
    /** Os números do reconhecimento, para o painel de diagnóstico. */
    readings: () => views.map((view) => view && !view.gone && { ...soloScores(view.reading), lean: view.reading.lean, near: view.near, pinch: view.reading.pinch }),
    stop() {
      loop.stop();
      stopSizing();
      wall.stop();
      host.replaceChildren();
    },
  };
}
export type Theatre = ReturnType<typeof mountTheatre>;
