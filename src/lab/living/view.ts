import { bare, createLoop, grain, onSize } from "../loop";
import { createBeing, type Around, type Being } from "./being";
import { drawFace, skinOf, type Skin } from "./draw";
import { setTable, type Thing } from "./table";
import { createTrack, createWorld, extentOf, frameOf, type Frame, type Track } from "./track";
import type { Lips, Mood } from "./voice";
import type { Mark } from "./xray";
import { createWarp, MOST, type Bend, type Crop } from "./warp";

export type Event = { kind: Mood; id: number; seed: number; /** A voz, de fina a grossa. */ size: number };
type Options = {
  still: boolean;
  dark: boolean;
  /** Onde começam os botões, em pontos a partir do alto: a mesa de exemplo fica acima deles. */
  low(): number;
  onEvent(event: Event): void;
  /** Quantos estão vivos, e quem está escolhido. */
  onCast(count: number, chosen: number | null): void;
};
type Source = { kind: "table" | "photo" | "camera"; draw: TexImageSource & CanvasImageSource; w: number; h: number };
/** O rosto na imagem: centro em partes dela, tamanho em partes da largura. */
type Spot = { x: number; y: number; s: number; a: number };
type Member = { id: number; seed: number; being: Being; spot: Spot; skin: Skin; tint: number[]; track: Track | null; thing: string | null; voice: number; last: [number, number] | null; speed: [number, number]; here: boolean; fade: number };
type Part = "left" | "right" | "mouth" | "whole";

/** O quadro em que se procura e se mede: pequeno, para caber em cada piscar da câmera. */
const SMALL = 240;
/** O retrato que o rastreio guarda é um pouco maior que o rosto, para pegar a borda do objeto. */
const SIGHT = 1.35;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export type LifeView = ReturnType<typeof mountLife>;
export function mountLife(host: HTMLElement, { still, dark, low, onEvent, onCast }: Options) {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d", { alpha: false })!;
  host.append(canvas);
  const warp = bare() ? null : createWarp();
  const small = document.createElement("canvas");
  const eye = small.getContext("2d", { willReadFrequently: true })!;
  let pixels: Uint8ClampedArray | null = null;
  let [width, height, scale] = [1, 1, 1];
  let things: Thing[] = [];
  let night = dark;
  /** Até onde a mesa vai, e com que luz ela foi desenhada. */
  let [ground, drawn] = [0, dark];
  let source: Source = { kind: "table", draw: canvas, w: 1, h: 1 };
  let crop: Crop = { x: 0, y: 0, w: 1, h: 1 };
  let cast: Member[] = [];
  let chosen: number | null = null;
  let named = 0;
  let [frame, world]: [Frame | null, ReturnType<typeof createWorld>] = [null, createWorld()];
  let seen = -1;
  let finger: { x: number; y: number; until: number } | null = null;
  let hearing: number | null = null;
  let clock = 0;
  let marked = 0;
  let told = 0;
  let quiet = 5;
  let touched = false;
  let filming = false;
  let chatty = false;
  /** As dobras do último quadro, por objeto: só o raio X olha. */
  const folds = new Map<number, Bend>();

  const frameCrop = () => {
    const [wide, tall] = [width / source.w, height / source.h];
    const fit = Math.max(wide, tall);
    const [w, h] = [width / fit / source.w, height / fit / source.h];
    crop = { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
  };
  /** Da imagem para a tela, em pontos. */
  const onScreen = ({ x, y, s, a }: Spot) => ({ x: ((x - crop.x) / crop.w) * width, y: ((y - crop.y) / crop.h) * height, s: (s / crop.w) * width, a });
  const inImage = (x: number, y: number): [number, number] => [crop.x + (x / width) * crop.w, crop.y + (y / height) * crop.h];
  const local = (member: Member, x: number, y: number): [number, number] => {
    const at = onScreen(member.spot);
    const [dx, dy] = [(x - at.x) / at.s, (y - at.y) / at.s];
    return [Math.cos(at.a) * dx + Math.sin(at.a) * dy, -Math.sin(at.a) * dx + Math.cos(at.a) * dy];
  };

  /** Copia a imagem para o quadro pequeno, que dá a cor da pele e o rastreio. */
  const glance = () => {
    const fit = SMALL / Math.max(source.w, source.h);
    const [w, h] = [Math.max(8, Math.round(source.w * fit)), Math.max(8, Math.round(source.h * fit))];
    if (small.width !== w || small.height !== h) Object.assign(small, { width: w, height: h });
    eye.drawImage(source.draw, 0, 0, w, h);
    pixels = eye.getImageData(0, 0, w, h).data;
  };
  const tintOf = ({ x, y, s }: Spot) => {
    const sum = [0, 0, 0];
    if (!pixels) return sum;
    const [cx, cy, r] = [x * small.width, y * small.height, Math.max(2, s * small.width * 0.95)];
    let count = 0;
    for (let turn = 0; turn < 28; turn++) {
      const [px, py] = [Math.round(cx + Math.cos(turn * 2.4) * r * Math.sqrt(turn / 28)), Math.round(cy + Math.sin(turn * 2.4) * r * Math.sqrt(turn / 28))];
      if (px < 0 || py < 0 || px >= small.width || py >= small.height) continue;
      const at = (py * small.width + px) * 4;
      for (let part = 0; part < 3; part++) sum[part] += pixels[at + part];
      count++;
    }
    return sum.map((value) => value / Math.max(1, count));
  };
  /** O rastreio de um objeto, a partir de onde o rosto está. A cor ajuda a não trocar uma caneca por uma chaleira. */
  const watch = (one: Member) => {
    if (source.kind !== "camera" || !frame) return null;
    const { x, y, s, a } = one.spot;
    return createTrack(frame, { x: x * small.width, y: y * small.height, r: s * small.width * SIGHT, a }, (pose) => {
      const tint = tintOf({ x: pose.x / small.width, y: pose.y / small.height, s: pose.r / small.width / SIGHT, a: 0 });
      return Math.hypot(...tint.map((value, at) => value - one.tint[at])) < 46;
    });
  };
  const tell = () => onCast(cast.length, chosen);
  const voiceOf = (spot: Spot) => clamp((onScreen(spot).s / Math.min(width, height) - 0.05) / 0.2, 0, 1);
  const say = (member: Member, kind: Mood) => onEvent({ kind, id: member.id, seed: member.seed + Math.floor(clock * 10), size: member.voice });

  const birth = (spot: Spot, { nature, thing = null, voice, silent }: { nature?: number; thing?: string | null; voice?: number; silent?: boolean } = {}) => {
    const id = ++named;
    const seed = Math.floor(spot.x * 7919 + spot.y * 6101 + id * 131);
    const tint = tintOf(spot);
    const born = createBeing(seed, nature);
    const member: Member = { id, seed, being: born, spot, skin: skinOf(tint), tint, thing, track: null, voice: voice ?? voiceOf(spot), last: null, speed: [0, 0], here: true, fade: 1 };
    // Um quinto não cabe: o mais antigo volta a ser só um objeto.
    cast = [...cast.slice(-(MOST - 1)), member];
    member.track = watch(member);
    if (!silent) {
      [chosen, marked, quiet] = [id, clock, 4];
      say(member, "hello");
    }
    tell();
    return member;
  };
  const spotOf = ({ x, y, s }: Thing): Spot => ({ x: x / width, y: y / height, s: s / width, a: 0 });
  const lay = () => {
    if (source.kind !== "table") return;
    // Um cartão que se fecha não derruba a mesa: ela só se mexe quando falta espaço.
    const floor = clamp(low(), height * 0.45, height);
    if (ground && floor >= ground && drawn === night) return;
    ground = Math.min(ground || height, floor);
    drawn = night;
    const set = setTable(width, height, ground, night, scale);
    things = set.things;
    source = { kind: "table", draw: set.canvas, w: set.canvas.width, h: set.canvas.height };
    frameCrop();
    glance();
    warp?.load(set.canvas);
    for (const member of cast) {
      const thing = things.find(({ name }) => name === member.thing);
      if (thing) [member.spot, member.last] = [spotOf(thing), null];
      member.tint = tintOf(member.spot);
      member.skin = skinOf(member.tint);
    }
  };
  /** A mesa nunca começa parada: dois já estão acordados. */
  const wake = () => {
    for (const name of ["mug", "plant"]) {
      const thing = things.find((one) => one.name === name)!;
      birth(spotOf(thing), { nature: thing.nature, thing: name, voice: thing.voice, silent: true });
    }
    chosen = cast[0].id;
    tell();
  };

  const unsize = onSize(host, (w, h) => {
    [width, height, scale] = [w, h, Math.min(2, devicePixelRatio) * grain()];
    Object.assign(canvas, { width: Math.round(w * scale), height: Math.round(h * scale) });
    ground = 0;
    if (source.kind === "table") {
      lay();
      if (!named) wake();
    } else frameCrop();
  });

  const follow = () => {
    const was = frame;
    frame = frameOf(pixels!, small.width, small.height);
    if (!was || was[0].w !== frame[0].w) return;
    const shift = cast.length ? world(was, frame) : null;
    for (const member of cast) {
      if (!member.track || held?.id === member.id) continue;
      member.track.step(was, frame, shift);
      const { x, y, r, a } = member.track.pose;
      member.spot = { x: x / small.width, y: y / small.height, s: r / small.width / SIGHT, a };
      member.here = member.track.seen;
      const fresh = tintOf(member.spot);
      if (!member.here) continue;
      member.tint = member.tint.map((value, at) => value + (fresh[at] - value) * 0.04);
      member.skin = skinOf(member.tint);
    }
  };
  /** Cada quadro novo da câmera é medido uma vez, e é ele que se desenha: o rosto nunca chega atrasado. */
  const receive = () => {
    const video = source.draw as HTMLVideoElement;
    if (video.readyState < 2 || video.currentTime === seen) return;
    seen = video.currentTime;
    if (video.videoWidth !== source.w || video.videoHeight !== source.h) {
      // O celular virou.
      [source.w, source.h, frame] = [video.videoWidth, video.videoHeight, null];
      frameCrop();
    }
    glance();
    warp?.load(video);
    follow();
  };

  let held: { id: number; part: Part; from: [number, number]; start: [number, number]; moved: boolean; fresh: boolean } | null = null;
  const fingers = new Map<number, [number, number]>();
  let apart = 0;
  const member = (id: number | null) => cast.find((one) => one.id === id);
  const hit = (x: number, y: number): [Member, Part] | null => {
    for (const one of [...cast].reverse()) {
      if (!one.here) continue;
      const [lx, ly] = local(one, x, y);
      const { left, right, mouth } = one.being.parts;
      const gap = one.being.nature.gap;
      if (Math.hypot(lx - left[0] * gap, ly - left[1]) < 0.42) return [one, "left"];
      if (Math.hypot(lx - right[0] * gap, ly - right[1]) < 0.42) return [one, "right"];
      if (Math.hypot((lx - mouth[0]) * 0.7, ly - mouth[1]) < 0.32) return [one, "mouth"];
      if (Math.hypot(lx, (ly - 0.25) * 0.85) < 1.05) return [one, "whole"];
    }
    return null;
  };
  /** O objeto andou na imagem por mãos da pessoa: o rastreio recomeça dali. */
  const anchor = (one: Member) => {
    one.track = watch(one);
    one.last = null;
  };
  const resize = (one: Member, by: number) => {
    const most = (Math.min(width, height) * 0.34 * crop.w) / width;
    one.spot = { ...one.spot, s: clamp(one.spot.s * by, most * 0.1, most) };
    if (!one.thing) one.voice = voiceOf(one.spot);
    [marked, one.thing] = [clock, null];
    anchor(one);
  };
  /** Onde o rosto cabe no que foi tocado. */
  const fitAt = (x: number, y: number): Spot => {
    const [ix, iy] = inImage(x, y);
    const usual = (Math.min(width, height) * 0.1 * crop.w) / width;
    const extent = pixels && extentOf(pixels, small.width, small.height, ix * small.width, iy * small.height);
    if (!extent) return { x: ix, y: iy, s: usual, a: 0 };
    const s = clamp(Math.min(extent.w / 1.95, extent.h / 1.9) / small.width, usual * 0.35, usual * 2.4);
    // Mais para o meio do objeto do que para o dedo, sem sair de onde se tocou.
    const near = (from: number, to: number) => from + clamp((to - from) * 0.75, -s * 1.6, s * 1.6);
    return { x: near(ix, extent.x / small.width), y: near(iy, extent.y / small.height - ((s * small.width) / small.height) * 0.25), s, a: 0 };
  };
  const give = (x: number, y: number) => {
    touched = true;
    const thing = things.find(({ name, box: [left, top, right, foot] }) => source.kind === "table" && !cast.some((one) => one.thing === name) && x > left && x < right && y > top && y < foot);
    return thing ? birth(spotOf(thing), { nature: thing.nature, thing: thing.name, voice: thing.voice }) : birth(fitAt(x, y));
  };

  const loop = createLoop({
    step(seconds) {
      clock += seconds;
      if (source.kind === "camera") receive();
      const spoke = cast.find((one) => one.being.talking);
      const bends: Bend[] = [];
      folds.clear();
      for (const one of cast) {
        const at = onScreen(one.spot);
        if (one.last && seconds) {
          // A velocidade na tela, sem o tremor da mão.
          const ease = 1 - Math.exp(-seconds * 12);
          one.speed = one.speed.map((value, side) => value + (([at.x, at.y][side] - one.last![side]) / at.s / seconds - value) * ease) as [number, number];
        }
        one.last = [at.x, at.y];
        one.fade = clamp(one.fade + (one.here ? 6 : -4) * seconds, 0, 1);
        const see = (x: number, y: number) => local(one, x, y);
        const others = cast.filter((other) => other !== one && other.here).map(({ spot }) => onScreen(spot));
        const bareThings = source.kind === "table" ? things.filter(({ name }) => !cast.some(({ thing }) => thing === name)) : [];
        const loud = spoke && spoke !== one && spoke.here ? onScreen(spoke.spot) : null;
        const around: Around = {
          finger: finger && finger.until > clock && !held ? see(finger.x, finger.y) : null,
          speaker: loud && see(loud.x, loud.y),
          mates: [...others, ...bareThings].map(({ x, y }) => see(x, y)),
          hearing: one.id === chosen ? hearing : hearing !== null ? 0 : null,
          speed: held?.id === one.id && held.part === "whole" ? [one.speed[0] * 0.7, one.speed[1] * 0.7] : one.speed,
          still,
        };
        const [wasDizzy, wasBored] = [one.being.dizzy, one.being.bored];
        one.being.step(seconds, around);
        if (one.here && one.being.dizzy && !wasDizzy) say(one, "dizzy");
        if (one.here && wasBored <= 24 && one.being.bored > 24) say(one, "yawn");
        const { squash, lean, open } = one.being.face;
        if (one.fade <= 0.02) continue;
        const fold = { ...at, squash: squash * one.fade, lean: lean * one.fade, jaw: open * one.fade, mouth: one.being.parts.mouth[1] };
        bends.push(fold);
        folds.set(one.id, fold);
      }
      // Quando sobra silêncio, eles conversam entre si. O som só existe depois de alguém tocar na tela.
      quiet -= seconds;
      if (spoke || hearing !== null || held) quiet = Math.max(quiet, 3.5);
      const present = cast.filter((one) => one.here);
      if (quiet <= 0 && chatty && present.length > 1) {
        const [asks, answers] = [...present].sort(() => Math.random() - 0.5);
        say(asks, "chat");
        later = { at: clock + 1.5, id: answers.id, kind: Math.random() < 0.4 ? "laugh" : "chat" };
        quiet = 9 + Math.random() * 7;
      }
      if (later && clock > later.at) {
        const one = member(later.id);
        if (one && hearing === null) say(one, later.kind);
        later = null;
      }

      // Para os testes: quem está acordado, e onde.
      if (clock > told) {
        told = clock + 0.2;
        host.dataset.faces = JSON.stringify(cast.map((one) => ({ ...Object.fromEntries(Object.entries(onScreen(one.spot)).map(([name, value]) => [name, Math.round(value * 100) / 100])), here: one.here, open: Math.round(one.being.face.open * 100) / 100, talking: one.being.talking, mouth: one.being.parts.mouth.map((value) => Math.round(value * 100) / 100), nature: one.being.nature.name })));
      }

      c.setTransform(1, 0, 0, 1, 0, 0);
      if (warp) {
        warp.draw(width, height, scale, crop, bends);
        c.drawImage(warp.canvas, 0, 0);
      } else c.drawImage(source.draw, crop.x * source.w, crop.y * source.h, crop.w * source.w, crop.h * source.h, 0, 0, canvas.width, canvas.height);
      for (const one of cast) {
        if (one.fade <= 0.02) continue;
        const at = onScreen(one.spot);
        const [cos, sin] = [Math.cos(at.a) * at.s * scale, Math.sin(at.a) * at.s * scale];
        c.setTransform(cos, sin, -sin, cos, at.x * scale, at.y * scale);
        c.globalAlpha = one.fade;
        drawFace(c, one.being, one.skin);
        const fresh = 1 - (clock - marked) / 1.3;
        if (one.id === chosen && fresh > 0 && !filming) {
          c.globalAlpha = Math.min(1, fresh * 2) * 0.9;
          c.strokeStyle = "#fff";
          c.lineWidth = 0.035;
          c.setLineDash([0.09, 0.11]);
          c.beginPath();
          c.ellipse(0, 0.2, 1.22, 1.28, 0, 0, 7);
          c.stroke();
          c.setLineDash([]);
        }
        c.globalAlpha = 1;
      }
      // Um convite em cima de quem ainda dorme: toque aqui.
      if (source.kind === "table" && !touched && !filming) {
        const thing = things.find(({ name }) => name === (width > height ? "kettle" : "pear"));
        if (thing) {
          c.setTransform(scale, 0, 0, scale, thing.x * scale, thing.y * scale);
          for (const lag of still ? [0.35] : [0, 0.5]) {
            const part = still ? lag : (clock / 1.7 + lag) % 1;
            c.globalAlpha = (1 - part) * 0.95;
            c.strokeStyle = "#fff";
            c.lineWidth = 3;
            c.beginPath();
            c.arc(0, 0, 10 + part * thing.s * 1.1, 0, 7);
            c.stroke();
          }
          c.globalAlpha = 1;
          c.fillStyle = "#fff";
          c.beginPath();
          c.arc(0, 0, 7, 0, 7);
          c.fill();
        }
      }
    },
  });
  let later: { at: number; id: number; kind: Mood } | null = null;

  return {
    canvas,
    /** Para o raio X: onde cada rosto está, os pontos que o seguram e como a imagem se dobra nele. */
    marks(): Mark[] {
      return cast.map((one) => {
        const at = onScreen(one.spot);
        const on = (x: number, y: number) => ({ x: at.x + at.s * (Math.cos(at.a) * x - Math.sin(at.a) * y), y: at.y + at.s * (Math.sin(at.a) * x + Math.cos(at.a) * y) });
        const points = (one.track?.points ?? []).map(([x, y]) => onScreen({ x: x / small.width, y: y / small.height, s: 0, a: 0 }));
        return { ...at, points, here: one.here, bend: folds.get(one.id) ?? null, eyes: [on(...one.being.parts.left), on(...one.being.parts.right)] };
      });
    },
    get kind() {
      return source.kind;
    },
    get count() {
      return cast.length;
    },
    get chosen() {
      return chosen;
    },
    show(next: { draw: TexImageSource & CanvasImageSource; w: number; h: number; live: boolean } | null) {
      [cast, chosen, held, later, frame, seen, touched] = [[], null, null, null, null, -1, false];
      world = createWorld();
      if (!next) {
        source = { ...source, kind: "table" };
        ground = 0;
        lay();
        wake();
        return;
      }
      things = [];
      source = { kind: next.live ? "camera" : "photo", draw: next.draw, w: next.w, h: next.h };
      frameCrop();
      if (!next.live) {
        glance();
        warp?.load(next.draw);
      }
      tell();
    },
    down(id: number, x: number, y: number) {
      fingers.set(id, [x, y]);
      finger = { x, y, until: clock + 1.6 };
      if (fingers.size === 2) {
        const [one, two] = [...fingers.values()];
        apart = Math.hypot(one[0] - two[0], one[1] - two[1]);
        // O segundo dedo diz que era uma pinça, e não um toque.
        if (held) held.moved = true;
        return;
      }
      const found = hit(x, y);
      if (found) [chosen, marked] = [found[0].id, clock];
      held = { id: found?.[0].id ?? -1, part: found?.[1] ?? "whole", from: [x, y], start: [x, y], moved: false, fresh: !found };
      if (found) tell();
    },
    move(id: number, x: number, y: number) {
      finger = { x, y, until: clock + 1.6 };
      if (!fingers.has(id)) return;
      fingers.set(id, [x, y]);
      const one = member(held?.id ?? chosen);
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()];
        const now = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const target = one ?? member(chosen);
        if (target && apart > 10) resize(target, now / apart);
        apart = now;
        return;
      }
      if (!held || !one) {
        if (held && Math.hypot(x - held.start[0], y - held.start[1]) > 12) held.moved = true;
        return;
      }
      if (!held.moved && Math.hypot(x - held.start[0], y - held.start[1]) < 7) return;
      held.moved = true;
      if (held.part === "whole") {
        const [from, to] = [inImage(...held.from), inImage(x, y)];
        one.spot = { ...one.spot, x: one.spot.x + to[0] - from[0], y: one.spot.y + to[1] - from[1] };
        one.thing = null;
      } else {
        const [from, to] = [local(one, ...held.from), local(one, x, y)];
        const part = one.being.parts[held.part];
        one.being.parts[held.part] = [clamp(part[0] + to[0] - from[0], -2, 2), clamp(part[1] + to[1] - from[1], -2, 2.4)];
      }
      held.from = [x, y];
      marked = clock;
    },
    up(id: number, x: number, y: number, cancelled = false) {
      fingers.delete(id);
      const was = held;
      if (fingers.size) return;
      held = null;
      if (!was || cancelled) return;
      const one = member(was.id);
      if (was.fresh) return void (!was.moved && give(x, y));
      if (!one) return;
      if (was.moved) return was.part === "whole" ? anchor(one) : undefined;
      // Cutucar: no olho dói, no resto faz cócegas.
      one.being.poke();
      say(one, was.part === "left" || was.part === "right" ? "ouch" : "laugh");
      quiet = Math.max(quiet, 4);
    },
    leave: () => void (finger = null),
    zoom(by: number) {
      const one = member(chosen);
      if (one) resize(one, by);
    },
    nudge(dx: number, dy: number) {
      const one = member(chosen);
      if (!one) return;
      one.spot = { ...one.spot, x: one.spot.x + (dx / width) * crop.w, y: one.spot.y + (dy / height) * crop.h };
      [one.thing, marked] = [null, clock];
      anchor(one);
    },
    /** Dá vida sem apontar: ao próximo da mesa, ou ao que está no meio da imagem. */
    wakeNext() {
      const thing = source.kind === "table" && things.find(({ name }) => !cast.some((one) => one.thing === name));
      if (thing) give(thing.x, thing.y);
      else give(width / 2, height * 0.42);
    },
    pick() {
      const at = cast.findIndex((one) => one.id === chosen);
      if (cast.length) [chosen, marked] = [cast[(at + 1) % cast.length].id, clock];
      tell();
    },
    change() {
      const one = member(chosen);
      if (!one) return;
      one.being.change();
      say(one, "hello");
    },
    remove() {
      cast = cast.filter((one) => one.id !== chosen);
      chosen = cast.at(-1)?.id ?? null;
      marked = clock;
      tell();
    },
    /** A boca dele acompanha uma fala que começa daqui a `wait` segundos. */
    say(id: number | null, lips: Lips, wait: number) {
      const one = member(id);
      for (const other of cast) if (other !== one) other.being.hush();
      one?.being.say(lips, wait);
      later = null;
    },
    /** Depois que alguém fala com a voz da pessoa, outro pode achar graça. */
    react(after: number) {
      const others = cast.filter((one) => one.id !== chosen && one.here);
      if (others.length) later = { at: clock + after, id: others[Math.floor(Math.random() * others.length)].id, kind: Math.random() < 0.6 ? "laugh" : "chat" };
      quiet = after + 8;
    },
    /** A força da voz da pessoa, de 0 a 1. Vazio quando ela não está falando. */
    hear: (level: number | null) => void (hearing = level),
    chatter: (on: boolean) => void (chatty = on),
    film: (on: boolean) => void (filming = on),
    voiceOf: (id: number | null) => member(id)?.voice ?? 0.4,
    shade(next: boolean) {
      night = next;
      lay();
    },
    /** Os botões mudaram de altura: a mesa de exemplo se arruma acima deles. */
    settle: lay,
    stop() {
      loop.stop();
      unsize();
      warp?.stop();
      canvas.remove();
    },
  };
}
