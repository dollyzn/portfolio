import { createLoop, onSize } from "../loop";
import { drawCan, drawParrot, ECHO, MACAW, printLabel, type Label } from "./actors";
import { flowers, ledge, paintTown, planOf, type Paint, type Plan } from "./town";
import { arrives, isOver, PERCH, REST, swingAt, tautOf, type Wave } from "./wire";

/** O fio se afasta: cada pedaço mais longe ocupa menos tela. */
const DEPTH = 3.1;
const partOf = (along: number) => along / (DEPTH - along * (DEPTH - 1));
const scaleAt = (part: number) => 1 / (1 + part * (DEPTH - 1));
const POINTS = 170;
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const ease = (from: number, to: number, seconds: number, pace: number) => from + (to - from) * (1 - Math.exp(-seconds * pace));

type Say = Wave & { /** O papagaio abre o bico enquanto ela sai. */ beak?: boolean };
type Options = { paint: Paint; labels: [mine: Label, theirs: Label]; font: string; still: boolean; foot(): number; /** O volume de quem fala agora, aqui e lá. */ talk(): number; farTalk(): number; onFrame?(taut: number): void };
export type Spot = "can" | "wire" | "bird" | null;

export function mountStreet(host: HTMLElement, { paint: first, labels, font, still, foot, talk, farTalk, onFrame }: Options) {
  const canvas = host.appendChild(document.createElement("canvas"));
  const c = canvas.getContext("2d")!;
  const back = document.createElement("canvas");
  const prints = labels.map((label) => printLabel(label, font));
  const hues = [labels[0].band, labels[1].band];
  let paint = first;
  let plan: Plan = planOf(800, 600, 400);
  let sharp = 1;
  let waves: Say[] = [];
  let pull = REST;
  let theirs = PERCH;
  let shown = { pull: REST, theirs: PERCH, taut: tautOf(REST, PERCH) };
  let side = 0;
  let sideGoal = 0;
  let person = false;
  /** O papagaio sai da janela e pousa no fio quando chega alguém: de 0 a 1. */
  let away = 0;
  const hop = { near: 0, far: 0, bird: 0 };
  let plucked = -Infinity;
  let pluckedAt = 0.5;
  let pose = { beak: 0, ear: 0, glow: 0, mine: 0 };
  let blink = 2;
  let petted = -Infinity;
  const clock = () => performance.now() / 1000;

  const draft = () => {
    // Quem sai do experimento esconde a cena antes de desmontar: sem largura, os frisos da ladeira andariam de zero em zero, para sempre.
    if (!host.clientWidth || !host.clientHeight) return;
    plan = planOf(host.clientWidth, host.clientHeight, foot());
    for (const sheet of [canvas, back]) Object.assign(sheet, { width: Math.round(plan.width * sharp), height: Math.round(plan.height * sharp) });
    const ink = back.getContext("2d")!;
    ink.setTransform(sharp, 0, 0, sharp, 0, 0);
    paintTown(ink, paint, plan);
  };
  const off = onSize(host, () => {
    sharp = Math.min(2, devicePixelRatio);
    draft();
  });
  // A legenda muda de tamanho quando alguém entra ou o microfone liga: o parapeito vai junto.
  let checked = 0;

  /** Onde tudo está agora: as duas latas, o fio e quem mora do outro lado. */
  const stand = (now: number) => {
    const { near, there, reach } = plan;
    const size = there.tall * 0.82;
    const perch = { x: there.x + there.wide * 0.66, y: there.y + there.tall };
    const small = { radius: there.tall * 0.125, long: there.tall * 0.25 };
    const lean = (shown.theirs - PERCH) * there.tall * 0.14;
    const lips = { x: perch.x - size * 0.4 + lean, y: perch.y - size * 0.7 - lean * 0.3 };
    const slope = Math.atan2(lips.y - near.y, lips.x - near.x);
    const farTurn = slope * 0.5;
    const end = { x: lips.x - Math.cos(farTurn) * small.long, y: lips.y - Math.sin(farTurn) * small.long };
    const [ax, ay] = [Math.cos(slope), Math.sin(slope)];
    const out = (shown.pull - REST) * reach;
    const shake = still ? 0 : hop.near;
    const mid = { x: near.x - ax * out - ay * side + Math.sin(now * 91) * shake, y: near.y - ay * out + ax * side + Math.cos(now * 77) * shake + (still ? 0 : Math.sin(now * 1.3) * near.radius * 0.03) };
    const sag = (1 - shown.taut) ** 1.3 * Math.hypot(end.x - near.x, end.y - near.y) * 0.3 + 2;
    // A lata aponta para onde o fio sai dela.
    const turn = Math.atan2(end.y - mid.y + sag * 1.5, end.x - mid.x);
    const long = near.radius * 2.15;
    const face = { x: mid.x - (Math.cos(turn) * long) / 2, y: mid.y - (Math.sin(turn) * long) / 2 };
    const tail = { x: face.x + Math.cos(turn) * long, y: face.y + Math.sin(turn) * long };
    return { size, perch, small, lips, farTurn, end, mid, turn, long, face, tail, sag };
  };
  type Stand = ReturnType<typeof stand>;
  let now = clock();
  let where = stand(now);

  /** O fio parado, sem onda nenhuma: um arco que o peso faz. */
  const rest = ({ tail, end, sag }: Stand, along: number) => ({ x: tail.x + (end.x - tail.x) * along, y: tail.y + (end.y - tail.y) * along + sag * 4 * along * (1 - along) * (1.25 - along * 0.5) });

  const string = (at: Stand) => {
    const loud = plan.near.radius * 0.62;
    const line: { x: number; y: number; nx: number; ny: number; size: number; mine: number; theirs: number; part: number; shiver: number }[] = [];
    const ring = now - plucked;
    for (let step = 0; step <= POINTS; step++) {
      const along = step / POINTS;
      const [here, next] = [rest(at, along), rest(at, along + 0.004)];
      const long = Math.hypot(next.x - here.x, next.y - here.y) || 1;
      const part = partOf(along);
      const size = scaleAt(part);
      const pin = Math.min(1, along * 22, (1 - along) * 26);
      let [mine, theirs] = [0, 0];
      for (const wave of waves) {
        const swing = swingAt(wave, part, now, shown.taut);
        if (wave.from === "near") mine = Math.max(mine, swing);
        else theirs = Math.max(theirs, swing);
      }
      const shiver = ring < 1.6 ? Math.exp(-ring * 3.4) * Math.sin(along * Math.PI) ** 0.6 * Math.exp(-(((along - pluckedAt) * (1.6 - ring)) ** 2)) : 0;
      line.push({ ...here, nx: -(next.y - here.y) / long, ny: (next.x - here.x) / long, size, mine: mine * pin * loud * size, theirs: theirs * pin * loud * size, part, shiver });
    }
    type Point = (typeof line)[number];
    const strand = (shift: (point: Point, step: number) => number, tone: string, wide: number, alpha: number) => {
      // O fio afina com a distância: três traços bastam.
      c.strokeStyle = tone;
      c.globalAlpha = alpha;
      c.lineJoin = c.lineCap = "round";
      for (const [from, to] of [[0, 0.34], [0.34, 0.68], [0.68, 1]]) {
        c.beginPath();
        for (let step = Math.floor(from * POINTS); step <= Math.ceil(to * POINTS); step++) {
          const point = line[Math.min(POINTS, step)];
          const by = shift(point, step);
          c.lineTo(point.x + point.nx * by, point.y + point.ny * by);
        }
        c.lineWidth = wide * line[Math.round(((from + to) / 2) * POINTS)].size;
        c.stroke();
      }
      c.globalAlpha = 1;
    };
    for (const [key, tone] of [["mine", hues[0]], ["theirs", hues[1]]] as const) {
      if (!line.some((point) => point[key] > 0.4)) continue;
      // O corpo da onda: tudo por onde o fio passou.
      c.beginPath();
      for (const point of line) c.lineTo(point.x + point.nx * point[key], point.y + point.ny * point[key]);
      for (const point of line.toReversed()) c.lineTo(point.x - point.nx * point[key], point.y - point.ny * point[key]);
      c.closePath();
      c.fillStyle = tone;
      c.globalAlpha = 0.3;
      c.fill();
      c.globalAlpha = 1;
      for (const [turns, pace, alpha] of [[38, 19, 0.95], [61, -23, 0.6]]) strand((point, step) => point[key] * Math.sin(point.part * turns * 6.283 - (still ? 0 : now * pace) + step * 0.02), tone, plan.small ? 4.5 : 6, alpha);
    }
    const sway = (point: Point) => point.shiver * plan.near.radius * 0.3 * (still ? 0.3 : Math.sin(now * 96)) + (point.mine + point.theirs) * 0.9 * Math.sin(point.part * 47 * 6.283 - (still ? 0 : now * 31));
    // Um contorno, para o fio aparecer no céu claro.
    strand(sway, "rgba(30,24,54,.55)", plan.small ? 5 : 7, 0.6);
    strand(sway, paint.string, plan.small ? 3.1 : 4.4, 1);
  };

  /** O som que entra ou sai pela boca da lata. */
  const rings = ({ face, turn }: Stand, level: number, tone: string, going: 1 | -1) => {
    if (level < 0.03) return;
    c.save();
    c.translate(face.x, face.y);
    c.rotate(turn + Math.PI);
    c.strokeStyle = tone;
    c.lineCap = "round";
    const { radius } = plan.near;
    for (let ring = 0; ring < 4; ring++) {
      const part = (((ring / 4 + (still ? 0.5 : now * 1.1 * going)) % 1) + 1) % 1;
      c.globalAlpha = Math.min(1, level * 1.5) * Math.sin(part * Math.PI);
      c.lineWidth = radius * 0.075 * (1 - part * 0.5);
      c.beginPath();
      const size = radius * (0.9 + part * 1.1);
      c.ellipse(radius * part * 0.9, 0, size * 0.5, size, 0, -0.85, 0.85);
      c.stroke();
    }
    c.restore();
    c.globalAlpha = 1;
  };

  const draw = (seconds: number) => {
    now = clock();
    if (now - checked > 0.25) {
      checked = now;
      if (Math.abs(foot() - plan.foot) > 3) draft();
    }
    waves = waves.filter((wave) => !isOver(wave, now));
    side = ease(side, sideGoal, seconds, 14);
    shown = { pull: ease(shown.pull, pull, seconds, 16), theirs: ease(shown.theirs, person ? theirs : PERCH, seconds, 11), taut: 0 };
    shown.taut = tautOf(shown.pull, shown.theirs);
    away = still ? Number(person) : clamp(away + (person ? seconds : -seconds) / 1.5);

    const level = (from: Wave["from"], part: number) => Math.max(0, ...waves.filter((wave) => wave.from === from).map((wave) => swingAt(wave, part, now, shown.taut)));
    const [lands, comes, speaks] = [level("near", 1), level("far", 0), Math.max(farTalk(), ...waves.filter((wave) => wave.beak).map((wave) => wave.level(now - wave.at)))];
    const mine = talk();
    const heed = Math.max(Math.min(1, lands * 2), mine > 0.05 ? 0.55 : 0, now - petted < 0.9 ? 1 : 0, waves.some((wave) => wave.from === "near" && now < arrives(wave) + wave.long) ? 0.7 : 0);
    pose = { beak: ease(pose.beak, Math.min(1, speaks * 1.5), seconds, 30), ear: ease(pose.ear, heed, seconds, 8), glow: ease(pose.glow, Math.min(1, comes * 1.6), seconds, 24), mine: ease(pose.mine, Math.min(1, mine * 1.4), seconds, 24) };
    hop.near = ease(hop.near, (comes * 0.06 + mine * 0.035) * plan.near.radius, seconds, 26);
    hop.far = ease(hop.far, (lands + speaks * 0.5) * plan.there.tall * 0.014, seconds, 26);
    blink -= seconds;
    if (blink < -0.16) blink = 1.6 + Math.random() * 3.4;

    where = stand(now);
    const at = where;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(back, 0, 0);
    c.setTransform(sharp, 0, 0, sharp, 0, 0);
    const calm = still ? 0 : 1;
    const lids = blink < 0 ? Math.sin((-blink / 0.16) * Math.PI) : 0;
    const body = { beak: pose.beak, ear: pose.ear, blink: lids, bob: calm * (0.5 + 0.5 * Math.sin(now * 2.1)) + pose.beak * 0.8, flap: null };
    const quake = { x: calm * Math.sin(now * 83) * hop.far, y: calm * Math.cos(now * 97) * hop.far };
    // Quem está na janela: o papagaio do eco ou, com alguém do outro lado, a arara dele.
    const [green, red] = [clamp(1 - away * 2.4), clamp(away * 2.4 - 1.2)];
    if (red > 0) drawParrot(c, at.perch.x + (1 - red) * at.size * 0.7 + (at.lips.x - at.perch.x + at.size * 0.4), at.perch.y, at.size, MACAW, body);
    if (green > 0 && away === 0) drawParrot(c, at.perch.x, at.perch.y, at.size, ECHO, body);
    if (green > 0 || red > 0) drawCan(c, prints[1], { x: at.end.x + quake.x, y: at.end.y + quake.y, turn: at.farTurn, radius: at.small.radius, long: at.small.long, shut: true, hue: hues[1], night: paint.night });
    ledge(c, paint, plan);
    flowers(c, paint, plan);
    string(at);
    if (away > 0) {
      // Ele voa da janela e pousa no meio do fio, de onde sente cada onda passar.
      const along = 0.6;
      const spot = rest(at, along);
      const ride = Math.max(level("near", partOf(along)), level("far", partOf(along)));
      hop.bird = ease(hop.bird, ride, seconds, 20);
      const way = away * away * (3 - 2 * away);
      const size = at.size * (1 + (0.52 - 1) * way);
      const x = at.perch.x + (spot.x - at.perch.x) * way;
      const y = at.perch.y + (spot.y - at.perch.y) * way - Math.sin(way * Math.PI) * at.size * 0.7 - hop.bird * size * 0.34;
      const flying = away < 1;
      drawParrot(c, x, y, size, ECHO, { beak: hop.bird * 0.7, ear: hop.bird, blink: lids, bob: body.bob, flap: flying ? now * 5 : hop.bird > 0.35 ? now * 6 : null }, person);
    }
    rings(at, pose.mine, hues[0], -1);
    rings(at, pose.glow, hues[1], 1);
    drawCan(c, prints[0], { x: at.face.x, y: at.face.y, turn: at.turn, radius: plan.near.radius, long: at.long, glow: Math.max(pose.glow, pose.mine * 0.8), hue: pose.glow > pose.mine ? hues[1] : hues[0], night: paint.night * 0.5 });
    onFrame?.(shown.taut);
  };
  const loop = createLoop({ step: draw, levels: 2, onLevel: () => ((sharp = Math.min(sharp, 1.25)), draft()) });

  return {
    add: (...more: Say[]) => void waves.push(...more),
    /** Esquece o que ainda estava no fio. */
    clear: () => void (waves = []),
    pull(much: number, aside = 0) {
      pull = much;
      sideGoal = clamp(aside, -plan.near.radius * 0.7, plan.near.radius * 0.7);
    },
    theirs: (much: number) => void (theirs = much),
    meet: (here: boolean) => void (person = here),
    pluck(along: number) {
      plucked = clock();
      pluckedAt = along;
    },
    pet: () => void (petted = clock()),
    get taut() {
      return shown.taut;
    },
    /** O que existe neste ponto da tela. */
    at(x: number, y: number): { spot: Spot; along: number } {
      const { radius } = plan.near;
      if (Math.hypot(x - where.mid.x, y - where.mid.y) < radius * 1.55) return { spot: "can", along: 0 };
      const { perch, size } = where;
      if (Math.abs(x - perch.x + size * 0.1) < size * 0.36 && y < perch.y && y > perch.y - size * 1.05) return { spot: "bird", along: 1 };
      for (let along = 0.02; along < 1; along += 0.01) {
        const point = rest(where, along);
        if (Math.hypot(point.x - x, point.y - y) < 22) return { spot: "wire", along };
      }
      return { spot: null, along: 0 };
    },
    /** O arrasto, em força e em desvio para o lado. */
    dragOf(dx: number, dy: number) {
      const slope = Math.atan2(where.lips.y - plan.near.y, where.lips.x - plan.near.x);
      return { much: -(dx * Math.cos(slope) + dy * Math.sin(slope)) / plan.reach, aside: -dx * Math.sin(slope) + dy * Math.cos(slope) };
    },
    /** O meio da minha lata, para os testes. */
    get mine() {
      return where.mid;
    },
    paint(next: Paint) {
      paint = next;
      draft();
    },
    stop() {
      loop.stop();
      off();
      canvas.remove();
    },
  };
}
export type StreetView = ReturnType<typeof mountStreet>;
