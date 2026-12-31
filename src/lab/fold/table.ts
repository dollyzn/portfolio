import { createLoop, onSize } from "../loop";
import { madeOf, RECIPES, type BeastId } from "./beasts";
import type { Known } from "./know";
import { alive, stroll } from "./life";
import { boundsOf, cornersOf, creaseOf, fold, sheet, topAt, type Layer, type Paper, type Spot } from "./paper";

export type Print = { ground: string; mark: string; /** O desenho do papel. */ motif: "waves" | "leaves" | "dots" | "arrows" | "scales" | "stars" };
export type Paint = { page: string; plain: string; edge: string; shade: string; guide: string; eye: string };
export type Guide = { from: Spot; to: Spot } | null;
/** O que o dedo está fazendo com o papel, na medida da folha. */
export type Drag = { from: Spot; to: Spot; caught: boolean } | null;

/** Uma dobra feita sozinha leva isto, em segundos. */
const FOLDING = 0.62;
/** Quanto a figura demora para achar o lugar e abrir os olhos. */
const WAKING = 0.75;
const TILE = 48;

/** Estampas de papel japonês, uma telha que se repete. */
function tileOf({ ground, mark, motif }: Print) {
  const tile = Object.assign(document.createElement("canvas"), { width: TILE * 2, height: TILE * 2 });
  const paint = tile.getContext("2d")!;
  paint.scale(2, 2);
  paint.fillStyle = ground;
  paint.fillRect(0, 0, TILE, TILE);
  paint.strokeStyle = paint.fillStyle = mark;
  paint.lineWidth = 1.5;
  const ring = (x: number, y: number, far: number) => {
    paint.beginPath();
    paint.arc(x, y, far, 0, Math.PI * 2);
    paint.stroke();
  };
  if (motif === "waves") {
    // Ondas: leques que se cobrem de cima para baixo.
    for (let row = -1; row < 6; row++)
      for (let column = -1; column < 3; column++) {
        const [x, y] = [column * 24 + (row % 2 ? 12 : 0), row * 12 + 12];
        paint.fillStyle = ground;
        paint.beginPath();
        paint.arc(x, y, 12, 0, Math.PI * 2);
        paint.fill();
        for (const far of [11.3, 7.6, 3.9]) ring(x, y, far);
      }
  } else if (motif === "leaves") {
    // Folha de cânhamo: seis pontas em cada estrela.
    for (const [x, y] of [[0, 0], [TILE, 0], [0, TILE], [TILE, TILE], [TILE / 2, TILE / 2]])
      for (let turn = 0; turn < 6; turn++) {
        const [near, far] = [(turn / 6) * Math.PI * 2, ((turn + 0.5) / 6) * Math.PI * 2];
        paint.beginPath();
        paint.moveTo(x, y);
        paint.lineTo(x + Math.cos(near) * 24, y + Math.sin(near) * 24);
        paint.lineTo(x + Math.cos(far) * 9, y + Math.sin(far) * 9);
        paint.closePath();
        paint.stroke();
      }
  } else if (motif === "arrows") {
    for (let column = 0; column < 4; column++)
      for (let row = -1; row < 5; row++) {
        const [x, y] = [column * 12, row * 12 + (column % 2 ? 6 : 0)];
        paint.beginPath();
        paint.moveTo(x + 1, y);
        paint.lineTo(x + 6, y + 5);
        paint.lineTo(x + 11, y);
        paint.lineTo(x + 11, y + 5);
        paint.lineTo(x + 6, y + 10);
        paint.lineTo(x + 1, y + 5);
        paint.fill();
      }
  } else if (motif === "scales") {
    for (let row = 0; row < 4; row++)
      for (let column = 0; column < 4; column++) {
        paint.beginPath();
        paint.moveTo(column * 12, row * 12 + 12);
        paint.lineTo(column * 12 + 6, row * 12 + 1.5);
        paint.lineTo(column * 12 + 12, row * 12 + 12);
        paint.fill();
      }
  } else {
    for (const [x, y] of [[12, 12], [36, 12], [0, 36], [24, 36], [48, 36]]) {
      paint.beginPath();
      if (motif === "dots") paint.arc(x, y, 4.2, 0, Math.PI * 2);
      else
        for (let turn = 0; turn < 10; turn++) {
          const angle = (turn / 10) * Math.PI * 2 - Math.PI / 2;
          paint.lineTo(x + Math.cos(angle) * (turn % 2 ? 2.4 : 6.4), y + Math.sin(angle) * (turn % 2 ? 2.4 : 6.4));
        }
      paint.fill();
    }
  }
  return tile;
}

export type Look = { paper: Paper; drag: Drag; guide: Guide; /** Ninguém mexeu ainda: a folha se oferece. */ fresh: boolean; pointer: Spot | null };

export function mountTable(host: HTMLElement, { paint: first, print: firstPrint, still, look }: { paint: Paint; print: Print; still: boolean; look(): Look }) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const paint = canvas.getContext("2d")!;
  let colours = first;
  let pattern = paint.createPattern(tileOf(firstPrint), "repeat")!;
  let [width, height, sharp, foot] = [1, 1, 1, 0.3];
  let view = { x: 0, y: 0, scale: 0 };
  let clock = 0;
  let idle = 0;
  /** A folha nova cai na mesa. */
  let landing = 0;
  let auto: { paper: Paper; from: Spot; to: Spot; part: number; back: boolean; done(): void } | null = null;
  let being: { id: BeastId; known: Known; since: number; made: Paper; glad: number } | null = null;

  const unsize = onSize(host, (across, down) => {
    [width, height] = [across, down];
    sharp = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(across * sharp);
    canvas.height = Math.round(down * sharp);
    view.scale = 0;
  });
  const room = () => ({ top: 58, tall: height * (1 - foot) - 58 });
  const wanted = (paper: Paper) => {
    const { top, tall } = room();
    const box = boundsOf(paper);
    const most = Math.min(tall * 0.46, width * 0.45);
    // A figura fica no meio e cresce um pouco quando encolhe, mas não a ponto de esconder que o papel é o mesmo.
    const scale = Math.min(most * 1.75, most * 1.9 / Math.max(box.width, box.height), (tall * 0.92) / box.height, (width * 0.9) / box.width);
    return { x: width / 2 - box.x * scale, y: top + tall / 2 - box.y * scale, scale };
  };

  const trace = (spots: readonly Spot[]) => {
    paint.beginPath();
    spots.forEach(({ x, y }) => paint.lineTo(x, y));
    paint.closePath();
  };
  /** Uma camada: a sombra no que está embaixo, o papel, a luz e o fio da borda. A estampa acompanha a folha pelas dobras. */
  const lay = ({ at, on, print }: Layer, { lift = 0, light = 0 }: { lift?: number; light?: number } = {}) => {
    paint.save();
    paint.shadowColor = colours.shade;
    paint.shadowBlur = (5 + lift * 26) * sharp;
    paint.shadowOffsetY = (1.5 + lift * 14) * sharp;
    trace(at);
    paint.fillStyle = colours.plain;
    paint.fill();
    paint.restore();
    if (print) {
      paint.save();
      trace(at);
      paint.clip();
      // Três cantos bastam para saber como este pedaço foi girado e virado.
      const [a, b] = [0, 1];
      let c = 2;
      for (let other = 2; other < on.length; other++) if (Math.abs((on[b].x - on[a].x) * (on[other].y - on[a].y) - (on[b].y - on[a].y) * (on[other].x - on[a].x)) > Math.abs((on[b].x - on[a].x) * (on[c].y - on[a].y) - (on[b].y - on[a].y) * (on[c].x - on[a].x))) c = other;
      const [ux, uy, vx, vy] = [on[b].x - on[a].x, on[b].y - on[a].y, on[c].x - on[a].x, on[c].y - on[a].y];
      const size = ux * vy - uy * vx;
      if (Math.abs(size) > 1e-7) {
        const [px, py, qx, qy] = [at[b].x - at[a].x, at[b].y - at[a].y, at[c].x - at[a].x, at[c].y - at[a].y];
        const [m, n, o, p] = [(px * vy - qx * uy) / size, (py * vy - qy * uy) / size, (qx * ux - px * vx) / size, (qy * ux - py * vx) / size];
        paint.transform(m, n, o, p, at[a].x - m * on[a].x - o * on[a].y, at[a].y - n * on[a].x - p * on[a].y);
        paint.scale(1 / 230, 1 / 230);
        paint.fillStyle = pattern;
        paint.fillRect(-300, -300, 600, 600);
      }
      paint.restore();
    }
    trace(at);
    if (light) {
      paint.fillStyle = light > 0 ? `rgb(255 255 255 / ${light})` : `rgb(30 15 0 / ${-light})`;
      paint.fill();
    }
    paint.strokeStyle = colours.edge;
    paint.lineWidth = 1.1 / view.scale;
    paint.stroke();
  };
  /** A luz vem de cima à esquerda: cada pedaço virado muda um tom. */
  const lightOf = ({ at, on, print }: Layer) => {
    const turned = Math.atan2(at[1].y - at[0].y, at[1].x - at[0].x) - Math.atan2(on[1].y - on[0].y, on[1].x - on[0].x);
    return Math.cos(turned + (print ? 0.6 : 2.2)) * 0.055 - 0.015;
  };
  /** A aba no ar: a curva junto ao vinco e a sombra que ela joga. */
  const flap = (paper: Paper, from: Spot, to: Spot, lift: number) => {
    const bent = fold(paper, from, to);
    const line = creaseOf(from, to);
    if (!bent || !line) return paper.forEach((layer) => lay(layer, { light: lightOf(layer) }));
    const count = bent.paper.length - bent.moved;
    bent.paper.forEach((layer, at) => lay(layer, { light: lightOf(layer), lift: at === count ? lift : 0 }));
    if (!lift) return;
    const [x, y] = [line.x * line.far, line.y * line.far];
    const curl = paint.createLinearGradient(x, y, x - line.x * 0.34, y - line.y * 0.34);
    curl.addColorStop(0, `rgb(40 20 0 / ${0.3 * lift})`);
    curl.addColorStop(0.2, `rgb(255 255 255 / ${0.34 * lift})`);
    curl.addColorStop(0.5, `rgb(40 20 0 / ${0.1 * lift})`);
    curl.addColorStop(1, "rgb(40 20 0 / 0)");
    paint.fillStyle = curl;
    for (const { at } of bent.paper.slice(count)) {
      trace(at);
      paint.fill();
    }
  };
  const eyes = (id: BeastId, time: number, glad: number, open: number, gaze: Spot) => {
    const { eyes: spots, nose } = RECIPES[id];
    const blink = still ? 1 : 1 - Math.max(0, 1 - Math.abs(((time + 0.4) % 3.7) - 0.09) / 0.09);
    paint.fillStyle = colours.eye;
    const size = id === "swan" ? 0.024 : 0.05;
    for (const spot of spots) {
      const { x, y } = alive(id, spot, time, glad);
      paint.beginPath();
      paint.ellipse(x, y, size * open, Math.max(0.006, size * 1.15 * open * (glad > 0.4 ? 0.35 : blink)), 0, 0, Math.PI * 2);
      paint.fill();
      if (open > 0.8 && blink > 0.6 && glad < 0.4) {
        paint.fillStyle = "#fff";
        paint.beginPath();
        paint.arc(x + gaze.x * size * 0.42 + size * 0.15, y + gaze.y * size * 0.42 - size * 0.25, size * 0.3, 0, Math.PI * 2);
        paint.fill();
        paint.fillStyle = colours.eye;
      }
    }
    if (nose) {
      const { x, y } = alive(id, nose, time, glad);
      paint.beginPath();
      paint.ellipse(x, y, 0.045 * open, 0.032 * open, 0, 0, Math.PI * 2);
      paint.fill();
    }
  };

  const loop = createLoop({
    step(seconds) {
      clock += seconds;
      landing = Math.min(1, landing + seconds * 1.9);
      const { paper, drag, guide, fresh, pointer } = look();
      paint.setTransform(sharp, 0, 0, sharp, 0, 0);
      paint.globalAlpha = 1;
      paint.fillStyle = colours.page;
      paint.fillRect(0, 0, width, height);
      const settle = 1 - Math.exp(-seconds * 6);

      if (being) {
        being.since += seconds;
        being.glad *= Math.exp(-seconds * 1.5);
        const { id, known, since, made, glad } = being;
        const awake = still ? 1 : Math.min(1, since / WAKING);
        const ease = awake * awake * (3 - 2 * awake);
        const time = still ? 0 : Math.max(0, since - WAKING * 0.7);
        const box = boundsOf(made);
        const { top, tall } = room();
        const stand = RECIPES[id].stand;
        const [long, high] = stand ? [box.height, box.width] : [box.width, box.height];
        const scale = Math.min((tall * 0.62) / high, (width * 0.7) / long, Math.min(width, tall) * 0.62);
        const walk = stroll(id, time, glad);
        paint.save();
        // Parte de como a pessoa deixou e chega em pé, no meio da mesa.
        const goal = { x: width / 2 + walk.x * scale, y: top + tall / 2 + walk.y * scale };
        const start = { x: view.x + known.from.x * view.scale, y: view.y + known.from.y * view.scale };
        paint.translate(start.x + (goal.x - start.x) * ease, start.y + (goal.y - start.y) * ease - Math.sin(ease * Math.PI) * 40);
        const turned = Math.atan2(Math.sin(known.angle), Math.cos(known.angle));
        paint.rotate(turned * (1 - ease) + (stand + walk.turn) * ease);
        const grown = view.scale / known.size + (scale - view.scale / known.size) * ease;
        // Do avesso, ela dá uma volta no ar.
        const face = known.mirror || RECIPES[id].back ? -Math.cos(ease * Math.PI) : 1;
        paint.scale(grown * (Math.abs(face) < 0.04 ? 0.04 : face), grown);
        paint.translate(-(known.to.x + (box.x - known.to.x) * ease), -(known.to.y + (box.y - known.to.y) * ease));
        const before = view.scale;
        view.scale = grown;
        made.forEach((layer) => lay({ ...layer, at: layer.at.map((spot) => alive(id, spot, time, glad)) }, { light: lightOf(layer) }));
        view.scale = before;
        const aim = pointer ? { x: (pointer.x - goal.x) / (width / 2), y: (pointer.y - goal.y) / (height / 2) } : { x: Math.sin(time * 0.6) * 0.6, y: 0 };
        // O corpo pode estar deitado na folha: o olhar volta para o lado certo.
        const [cos, sin] = [Math.cos(-stand), Math.sin(-stand)];
        eyes(id, time, glad, Math.min(1, Math.max(0, (awake - 0.7) / 0.3)), { x: Math.max(-1, Math.min(1, aim.x * cos - aim.y * sin)), y: Math.max(-1, Math.min(1, aim.x * sin + aim.y * cos)) });
        if (id === "whale" && awake === 1 && !still) {
          // Bolinhas de papel no lugar do esguicho.
          for (let drop = 0; drop < 9; drop++) {
            const part = (time * 0.7 + drop / 9) % 1;
            paint.fillStyle = drop % 2 ? colours.plain : colours.guide;
            paint.globalAlpha = 1 - part;
            paint.beginPath();
            paint.arc(-0.42 - Math.sin(part * Math.PI) * (0.34 + 0.05 * (drop % 3)), 0.24 + (part - 0.35) * 0.5 * ((drop % 3) - 1), 0.022, 0, Math.PI * 2);
            paint.fill();
          }
          paint.globalAlpha = 1;
        }
        paint.restore();
        return;
      }

      const goal = wanted(auto ? auto.paper : paper);
      if (!view.scale) view = goal;
      // Com o dedo no papel, a mesa não anda.
      else if (!drag && !auto) view = { x: view.x + (goal.x - view.x) * settle, y: view.y + (goal.y - view.y) * settle, scale: view.scale + (goal.scale - view.scale) * settle };
      idle = fresh && !drag && !auto ? idle + seconds : 0;
      const drop = still ? 1 : 1 - (1 - landing) ** 3;
      paint.save();
      paint.translate(view.x, view.y - (1 - drop) * height * 0.9);
      paint.rotate((1 - drop) * 0.7);
      paint.scale(view.scale, view.scale);

      if (auto) {
        auto.part = still ? 1 : Math.min(1, auto.part + seconds / FOLDING);
        const eased = auto.part * auto.part * (3 - 2 * auto.part);
        const part = auto.back ? 1 - eased : eased;
        // A ponta sobe em arco, e não em linha reta.
        const spot = { x: auto.from.x + (auto.to.x - auto.from.x) * part, y: auto.from.y + (auto.to.y - auto.from.y) * part };
        flap(auto.paper, auto.from, spot, Math.sin(part * Math.PI));
        if (auto.part >= 1) {
          const { done } = auto;
          auto = null;
          done();
        }
      } else if (drag) flap(paper, drag.from, drag.to, drag.caught ? 0.55 : 1);
      else if (fresh && idle > 0.7 && !guide && landing === 1) {
        // Uma ponta levanta sozinha e mostra que o outro lado tem cor.
        const rise = still ? 0.3 : 0.17 + 0.13 * Math.sin((idle - 0.7) * 2.1 - 1.2);
        flap(paper, { x: 0, y: -1 }, { x: 0.02, y: -1 + Math.max(0.02, rise) * 2 }, 0.85);
      } else paper.forEach((layer) => lay(layer, { light: lightOf(layer) }));

      if (guide && !auto && !drag && landing === 1) {
        const line = creaseOf(guide.from, guide.to);
        const under = topAt(paper, guide.from, 0.02);
        if (line && under >= 0) {
          paint.strokeStyle = colours.guide;
          paint.lineCap = "round";
          paint.lineWidth = 3 / view.scale;
          paint.setLineDash([9 / view.scale, 8 / view.scale]);
          const spots = paper.flatMap(({ at }) => at).map(({ x, y }) => x * -line.y + y * line.x);
          // O vinco, só em cima do papel.
          paint.save();
          paint.beginPath();
          for (const { at } of paper) at.forEach(({ x, y }, index) => (index ? paint.lineTo(x, y) : paint.moveTo(x, y)));
          paint.clip();
          paint.beginPath();
          for (const far of [Math.min(...spots), Math.max(...spots)]) paint.lineTo(line.x * line.far - line.y * far, line.y * line.far + line.x * far);
          paint.stroke();
          paint.restore();
          paint.setLineDash([]);
          const wave = still ? 1 : Math.min(1, ((clock * 0.6) % 1.25) / 0.85);
          const lean = 0.24 * (guide.to.x >= guide.from.x ? 1 : -1);
          const along = (part: number) => {
            const middle = { x: (guide.from.x + guide.to.x) / 2 - (guide.to.y - guide.from.y) * lean, y: (guide.from.y + guide.to.y) / 2 + (guide.to.x - guide.from.x) * lean };
            const [a, b, c] = [(1 - part) ** 2, 2 * part * (1 - part), part ** 2];
            return { x: guide.from.x * a + middle.x * b + guide.to.x * c, y: guide.from.y * a + middle.y * b + guide.to.y * c };
          };
          paint.beginPath();
          for (let part = 0; part <= wave; part += 0.04) paint.lineTo(along(part).x, along(part).y);
          paint.stroke();
          const [tip, back] = [along(wave), along(Math.max(0, wave - 0.06))];
          const way = Math.atan2(tip.y - back.y, tip.x - back.x);
          paint.fillStyle = colours.guide;
          paint.beginPath();
          for (const [turn, far] of [[0, 15], [2.4, 11], [-2.4, 11]]) paint.lineTo(tip.x + (Math.cos(way + turn) * far) / view.scale, tip.y + (Math.sin(way + turn) * far) / view.scale);
          paint.fill();
          paint.beginPath();
          paint.arc(guide.from.x, guide.from.y, 9 / view.scale, 0, Math.PI * 2);
          paint.fill();
        }
      }
      paint.restore();
    },
  });

  return {
    /** Da tela para a medida da folha. */
    spot(left: number, top: number): Spot {
      const box = host.getBoundingClientRect();
      return { x: (left - box.left - view.x) / view.scale, y: (top - box.top - view.y) / view.scale };
    },
    /** Quantos px valem uma medida da folha. */
    get scale() {
      return view.scale || 1;
    },
    /** O canto mais perto do dedo, ou o próprio ponto. */
    corner(paper: Paper, spot: Spot, near: number) {
      const found = cornersOf(paper).toSorted((a, b) => Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y))[0];
      return found && Math.hypot(found.x - spot.x, found.y - spot.y) < near ? found : topAt(paper, spot, 0.01) >= 0 ? spot : null;
    },
    get busy() {
      return !!auto;
    },
    /** Dobra sozinha, ou desdobra. */
    perform(paper: Paper, from: Spot, to: Spot, back: boolean, done: () => void) {
      auto = { paper, from, to, part: 0, back, done };
    },
    wake(known: Known) {
      being = { id: known.id, known, since: 0, made: madeOf(known.id), glad: 0 };
    },
    cheer() {
      if (being) being.glad = 1;
    },
    fresh(print: Print) {
      being = auto = null;
      landing = idle = 0;
      view = wanted(sheet());
      pattern = paint.createPattern(tileOf(print), "repeat")!;
    },
    paint: (next: Paint) => void (colours = next),
    raise(part: number) {
      foot = part;
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type Table = ReturnType<typeof mountTable>;
