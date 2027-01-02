import { createLoop, grain, onSize } from "../loop";
import { createSheet, rgbOf } from "../sheet";
import { fogAt, LEG, LONG, SHAPES, windOf, type Beast, type Spot } from "./chart";
import { drawBeast, type Ink } from "./beasts";
import { PROFILE } from "./shape";
import { GLOW, litBy, type Lamp, type Light, type Trip } from "./trip";

/**
 * O que se vê do barco, em xilogravura: tudo é tinta, e a luz do farol é que entalha o mar e as pedras.
 * Onde ela não chega, só há a espuma perto do casco e o que se ouve.
 */
const MOST = 14;
const EYE = 4.2;
const FAR = 78;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform vec2 size; uniform float horizon, focal, time, dawn, fog, still, run, flash;
uniform vec3 boat, ink, paper, tint, dusk;
uniform vec4 pool, beam, glow;
uniform vec4 rocks[${MOST}]; uniform vec4 marks[${MOST}]; uniform float count;
${PROFILE}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Um entalhe: linhas de largura proporcional à luz, sem serrilhado.
float cut(float at, float light, float soft) {
  float near = abs(fract(at) - 0.5) * 2.0;
  return smoothstep(1.0 - light - soft, 1.0 - light + soft, near) * step(0.012, light);
}
float poolAt(vec2 spot) {
  float reach = pool.z * (0.94 + 0.12 * noise(spot * 0.35 + 7.0));
  return pool.w * clamp((1.0 - distance(spot, pool.xy) / reach) * 2.6, 0.0, 1.0);
}
void main() {
  vec2 px = at * size;
  float up = px.y - horizon;
  float side = (px.x - size.x * 0.5) / focal;
  vec2 fwd = vec2(sin(boat.z), cos(boat.z)), right = vec2(fwd.y, -fwd.x);
  vec3 base = ink; float carve = 0.0; vec3 hue = paper;
  if (up >= 0.0) {
    // O céu: estrelas riscadas, e a aurora que sobe do horizonte em linhas.
    float turn = boat.z + atan(side);
    vec2 sky = vec2(turn * 14.0, up / size.y * 16.0);
    vec2 cell = floor(sky), part = fract(sky) - 0.5;
    float born = hash(cell + 3.0);
    vec2 star = part - (vec2(hash(cell + 11.0), hash(cell + 17.0)) - 0.5) * 0.7;
    float wink = mix(0.6 + 0.4 * sin(time * (1.0 + born * 2.0) + born * 40.0), 1.0, still);
    float line = min(abs(star.x) * 2.4 + abs(star.y) * 0.5, abs(star.y) * 2.4 + abs(star.x) * 0.5);
    carve = step(0.66, born) * smoothstep(0.055, 0.02, line * (1.6 - born * 0.9)) * wink * 0.75 * (1.0 - dawn) * (1.0 - fog * 0.8);
    float rise = clamp(dawn * 1.5 - up / size.y * 1.7, 0.0, 1.0);
    float rays = cut(up / size.y * 46.0 + 0.7 * noise(vec2(turn * 3.0, 2.0)), rise * 0.92, 0.12);
    base = mix(ink, dusk * 0.55, dawn * 0.7);
    hue = mix(paper, dusk, step(carve, rays)); carve = max(carve, rays);
  } else {
    float deep = -up;
    float away = ${EYE.toFixed(1)} * focal / deep;
    vec2 spot = boat.xy + fwd * away + right * side * away;
    float drift = noise(spot * 0.22 + vec2(0.0, time * 0.12 * (1.0 - still)));
    float wave = noise(spot * vec2(0.7, 0.7) + time * 0.25 * (1.0 - still) + 20.0);
    // As ondas guardam o tamanho na tela: de longe, cada risco vale por dois, e assim por diante.
    float level = log2(max(away, 3.0) / 3.0), low = floor(level), blend = level - low;
    float rows = (away + run) * 2.9 + drift * 3.4 + 0.5 * sin(side * away * 0.55 + time * 0.9 * (1.0 - still) + drift * 6.0);
    float light = poolAt(spot);
    float near = exp(-away * 0.17) * (0.42 + flash * 0.5);
    float all = clamp(max(light * (0.22 + wave * 0.5 + 0.1 * smoothstep(0.3, 1.0, light)), max(near * (0.25 + wave * 0.6), 0.025)) + dawn * 0.55 * (0.4 + wave * 0.6), 0.0, 0.94);
    all *= mix(1.0, exp(-away * 0.035), fog * 0.75);
    float step1 = exp2(-low), soft = clamp(2.9 * step1 * away * away / (${EYE.toFixed(1)} * focal) * 1.6, 0.05, 0.9);
    carve = mix(cut(rows * step1, all, soft), cut(rows * step1 * 0.5, all, soft), blend);
    // A borda da luz é um corte só, limpo.
    float rim = distance(spot, pool.xy) - pool.z * 0.985;
    hue = mix(paper, tint, clamp(light * 1.5, 0.0, 1.0));
    hue = mix(hue, dusk, dawn * 0.5 * (1.0 - light));
    base = mix(ink, tint * 0.3, light * 0.5);
    base = mix(base, dusk * 0.4, dawn * 0.5);
    carve = max(carve, pool.w * smoothstep(0.16 + away * 0.012, 0.04, abs(rim)) * 0.7 * step(0.25, drift));
  }
  // O facho: uma cunha de riscos da lanterna até o círculo.
  if (beam.w > 0.0) {
    vec2 from = glow.xy, along = beam.xy - from; float long2 = max(1.0, dot(along, along));
    float s = dot(px - from, along) / long2;
    float wide = mix(glow.z, beam.z, clamp(s, 0.0, 1.0));
    float across = ((px.x - from.x) * along.y - (px.y - from.y) * along.x) / sqrt(long2) / max(1.0, wide);
    float inside = smoothstep(1.02, 0.96, abs(across)) * smoothstep(-0.01, 0.02, s) * smoothstep(1.05, 0.9, s);
    float ray = cut(across * 5.5 + 0.25 * noise(vec2(s * 5.0, across * 3.0)), (0.3 + fog * 0.2) * (1.0 - s * 0.55), 0.14);
    float lit = inside * ray * beam.w * (up >= 0.0 ? 1.0 : 0.5);
    hue = mix(hue, tint, lit); carve = max(carve, lit * 0.85);
    base = mix(base, tint * 0.34, inside * beam.w * 0.5 * (1.0 - s * 0.5));
  }
  // As pedras, da mais longe à mais perto: a tinta de uma cobre a outra.
  for (int i = 0; i < ${MOST}; i++) {
    if (float(i) >= count) break;
    vec4 rock = rocks[i], mark = marks[i];
    float u = (px.x - rock.x) / rock.z;
    if (abs(u) > 1.25) continue;
    float v = (px.y - rock.y) / rock.w;
    float rough = (noise(vec2(u * 5.0 + mark.y, mark.y)) - 0.5) * 0.13 + (noise(vec2(u * 17.0 + mark.y, 4.0)) - 0.5) * 0.045;
    float top = abs(u) < 1.0 ? profileOf(mark.x, u) + rough * smoothstep(1.0, 0.8, abs(u)) : 0.0;
    bool body = abs(u) < 1.0 && v > -0.02 && v < top && !holed(mark.x, vec2(u, v));
    // Sem luz, sem espuma e sem dia, a pedra não está ali para ninguém.
    float there = clamp(mark.z * 4.0 + max(0.0, mark.w - 0.25) * 0.8 + dawn * 1.4, 0.0, 1.0);
    if (body && there > 0.01) {
      float depth = (top - v) * rock.w;
      float gap = clamp(rock.w / 10.0, 4.0, 15.0) * (1.0 + rough * 2.0);
      float lean = 0.62 + 0.38 * clamp(u * sign(glow.x - rock.x) + 0.3, -1.0, 1.0);
      float light = clamp(mark.z * lean * (0.72 - 0.3 * (top - v)) + dawn * 0.4 * lean, 0.0, 0.9);
      float carved = cut(depth / gap + 0.62 + 0.9 * (noise(vec2(u * 7.0, v * 7.0) + mark.y) - 0.5), light, 1.3 / gap);
      carved = max(carved, smoothstep(2.6, 1.0, depth) * clamp(mark.z * 1.4 + dawn + mark.w * 0.3, 0.0, 1.0));
      carve = mix(carve, carved, there);
      hue = mix(hue, mix(mix(paper, dusk, dawn * 0.4), tint, clamp(mark.z * 1.5, 0.0, 0.9)), there);
      base = mix(base, mix(ink * 0.72, tint * 0.2, mark.z * 0.6), there);
    }
    // A espuma aos pés se vê de perto mesmo no escuro.
    float foam = 0.0;
    for (float lane = 0.0; lane < 3.0; lane++) {
      float lap = px.y - rock.y + rock.z * (0.03 + lane * 0.055 + 0.018 * sin(u * (11.0 - lane * 2.0) + time * (1.7 - lane * 0.3) * (1.0 - still) + mark.y + lane * 2.0));
      float dash = smoothstep(0.34, 0.42, noise(vec2(u * (7.0 - lane) + mark.y + lane * 9.0, time * 0.5 * (1.0 - still))));
      foam = max(foam, smoothstep(1.0, 0.0, abs(lap) / clamp(rock.z * 0.014, 1.4, 5.0)) * dash * step(abs(u), 1.12 - lane * 0.08));
    }
    foam *= clamp(max(mark.w, mark.z * 1.3), 0.0, 1.0);
    if (foam > 0.02) { carve = max(carve, foam); hue = paper; }
  }
  // O clarão da lanterna lá no alto da torre.
  float halo = glow.w * (1.0 - s_(0.0, 1.0, distance(px, glow.xy) / (glow.z * 9.0)));
  base += tint * halo * halo * 0.55;
  float grainy = (hash(floor(px)) - 0.5) * 0.018;
  colour = vec4(mix(base, hue, clamp(carve, 0.0, 1.0)) + grainy, 1.0);
}`.replace("s_(0.0, 1.0,", "smoothstep(0.0, 1.0,");

export type Paint = { ink: string; paper: string; dusk: string; accent: string; lamps: Record<Lamp, string> };
export type Scene = { trip: Trip | null; /** O barco, no aparelho de quem conduz. */ light: Light; sail: boolean; crew: readonly Beast[]; /** Quando o lampião piscou, no relógio da tela. */ flashed: number; /** De 0, noite, a 1, dia. */ dawn: number; party: boolean };
type Options = { paint: Paint; still: boolean; /** Quanto do pé da tela os botões cobrem, em pixels. */ foot(): number; step(seconds: number, now: number): Scene };
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));

export function mountSea(host: HTMLElement, { paint, still, foot, step }: Options) {
  const [back, front] = [document.createElement("canvas"), document.createElement("canvas")];
  for (const canvas of [back, front]) {
    Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
    canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
  }
  const sheet = createSheet(back, FRAGMENT);
  const c = front.getContext("2d")!;
  const program = sheet.gl.getParameter(sheet.gl.CURRENT_PROGRAM) as WebGLProgram;
  const slots = { rocks: sheet.gl.getUniformLocation(program, "rocks"), marks: sheet.gl.getUniformLocation(program, "marks") };
  let [width, height, dense, share] = [0, 0, 1, 1];
  let colours = paint;
  let run = 0;
  let roll = 0;
  let last = { h: 0 };
  const crewAt: number[] = [];
  const resize = () => {
    dense = Math.min(2, devicePixelRatio || 1);
    const fine = Math.min(dense, 1.5) * share * grain();
    sheet.size(Math.round(width * fine), Math.round(height * fine));
    front.width = Math.round(width * dense);
    front.height = Math.round(height * dense);
  };
  const lens = () => {
    const low = Math.min(height * 0.42, foot());
    return { low, horizon: low + (height - low) * 0.56, focal: Math.min(width * 0.95, (height - low) * 1.15) };
  };
  /** De um ponto do mar para a tela: `y` contado do pé. */
  const placer = (boat: Spot & { h: number }) => {
    const { horizon, focal } = lens();
    const [sin, cos] = [Math.sin(boat.h), Math.cos(boat.h)];
    return ({ x, y }: Spot, high = 0) => {
      const [dx, dy] = [x - boat.x, y - boat.y];
      const away = dx * sin + dy * cos;
      const aside = dx * cos - dy * sin;
      const near = Math.max(0.6, away);
      return { away, aside, x: width / 2 + (aside / near) * focal, y: horizon + ((high - EYE) / near) * focal, zoom: focal / near };
    };
  };

  const draw = (scene: Scene, now: number) => {
    const { trip, light } = scene;
    if (!trip) return;
    const { boat, chart } = trip;
    const { low, horizon, focal } = lens();
    const see = placer(boat);
    const fine = back.width / width;
    const fog = fogAt(chart, boat);
    const tint = rgbOf(colours.lamps[light.lamp]);
    const flash = clamp(1 - (now - scene.flashed) / 0.7);
    // A pedra é alta: ela pega a sobra da luz em volta do círculo, e o facho que passa por cima.
    const [bx, by] = [chart.tower.x - light.x, chart.tower.y - light.y];
    const long = Math.hypot(bx, by);
    const spill = (rock: (typeof chart.rocks)[number]) => {
      if (!light.on) return 0;
      const [dx, dy] = [rock.x - light.x, rock.y - light.y];
      const round = clamp(1 - (Math.hypot(dx, dy) - rock.r - GLOW) / 9) * 0.7;
      const along = (dx * bx + dy * by) / long;
      const aside = Math.abs(dx * by - dy * bx) / long - rock.r * 0.6;
      return Math.max(round, along > 0 ? clamp(1 - aside / (GLOW * 0.8)) * clamp(1 - along / 52) * 0.8 : 0);
    };
    const shown = chart.rocks
      .map((rock) => ({ rock, at: see(rock) }))
      .filter(({ rock, at }) => at.away > 1.2 && at.away < FAR && Math.abs(at.x - width / 2) < width * 0.5 + rock.r * at.zoom * 1.3)
      .toSorted((a, b) => a.at.away - b.at.away)
      .slice(0, MOST)
      .reverse();
    const [places, marks] = [new Float32Array(MOST * 4), new Float32Array(MOST * 4)];
    shown.forEach(({ rock, at }, index) => {
      const lit = Math.max(litBy(chart, light, rock), spill(rock)) * (1 - fogAt(chart, rock) * 0.3) * (1 - clamp((at.away - 60) / 18)) * Math.exp(-at.away * 0.02 * fog);
      // O corpo fica na beira da pedra, e não no meio: quem encosta vê a batida.
      const close = Math.max(1, at.away - rock.r * 0.55);
      const zoom = focal / close;
      places.set([at.x * fine, (horizon - EYE * zoom) * fine, rock.r * 1.06 * zoom * fine, rock.tall * zoom * fine], index * 4);
      marks.set([SHAPES.indexOf(rock.shape), (rock.seed % 97) + 1, lit, clamp(1.35 - (at.away - rock.r) / 11)], index * 4);
    });
    const centre = see(light);
    const top = see(chart.tower, 30);
    const ahead = light.on && centre.away > 2 && top.away > 2;
    const reach = GLOW * (1 - fogAt(chart, light) * 0.35);
    sheet.set({
      size: [back.width, back.height],
      horizon: horizon * fine,
      focal: focal * fine,
      time: (now / 1) % 1000,
      dawn: scene.dawn,
      fog,
      still: Number(still),
      run: run % 512,
      flash,
      boat: [boat.x, boat.y, Math.atan2(Math.sin(boat.h), Math.cos(boat.h))],
      ink: rgbOf(colours.ink),
      paper: rgbOf(colours.paper),
      dusk: rgbOf(colours.dusk),
      tint,
      pool: [light.x, light.y, reach, Number(light.on)],
      beam: [centre.x * fine, centre.y * fine, Math.max(6, reach * centre.zoom * 0.96) * fine, ahead ? 1 : 0],
      glow: [top.x * fine, top.y * fine, Math.max(3, top.zoom * 1.4) * fine, top.away > 2 && light.on ? 1 : 0],
      count: shown.length,
    });
    for (const [name, list] of [["rocks", places], ["marks", marks]] as const) sheet.gl.uniform4fv(slots[name], list);
    sheet.draw();

    c.setTransform(dense, 0, 0, dense, 0, 0);
    c.clearRect(0, 0, width, height);
    const ink: Ink = { ink: colours.ink, paper: colours.paper, dim: colours.paper, accent: colours.accent };
    const hidden = (spot: Spot, wide: number) => shown.some(({ rock, at }) => {
      const mine = see(spot);
      return at.away < mine.away - 1 && Math.abs(at.x - mine.x) < rock.r * at.zoom * 0.7 - wide;
    });
    tower(see, scene, ink);
    for (let leg = 1; leg < 3; leg++) buoy(leg, see, hidden, scene, ink, now);
    hull(scene, ink, low, now, flash);
  };

  /** A torre, o cais e as casas do porto: longe, são só um ponto de luz. */
  function tower(see: ReturnType<typeof placer>, { trip, light, dawn, party }: Scene, { ink, paper, accent }: Ink) {
    const { chart } = trip!;
    const foot = see(chart.tower);
    if (foot.away < 2) return;
    const top = see(chart.tower, 30);
    const [x, low, high] = [foot.x, height - foot.y, height - top.y];
    const wide = Math.max(1.6, foot.zoom * 3.4);
    const shown = clamp(0.25 + dawn + Number(light.on) * 0.2 + (1 - foot.away / 260));
    c.globalAlpha = shown;
    c.fillStyle = ink;
    c.strokeStyle = paper;
    c.lineWidth = clamp(foot.zoom * 0.16, 0.7, 2.4);
    c.beginPath();
    c.moveTo(x - wide, low);
    c.lineTo(x - wide * 0.55, high + wide * 0.5);
    c.lineTo(x + wide * 0.55, high + wide * 0.5);
    c.lineTo(x + wide, low);
    c.closePath();
    c.fill();
    c.stroke();
    c.beginPath();
    for (let band = 1; band < 6; band++) {
      const at = band / 6;
      const half = wide * (1 - 0.45 * at);
      const y = low + (high + wide * 0.5 - low) * at;
      c.moveTo(x - half, y);
      c.lineTo(x + half, y);
    }
    c.stroke();
    c.globalAlpha = 1;
    c.fillStyle = light.on ? colours.lamps[light.lamp] : paper;
    c.beginPath();
    c.arc(x, high, Math.max(1.8, wide * 0.5), 0, 7);
    c.fill();
    // O porto: casas com janela acesa, que só se distinguem na chegada.
    for (let house = 0; house < 5; house++) {
      const spot = { x: chart.harbour.x + (house - 2) * 7 + (chart.harbour.x > chart.tower.x ? 9 : -9), y: LONG + 9 + (house % 2) * 4 };
      const at = see(spot);
      if (at.away < 3 || at.away > 170) continue;
      const [w, h] = [2.5 * at.zoom, (3.4 + (house % 3)) * at.zoom];
      const y = height - at.y;
      c.globalAlpha = clamp((170 - at.away) / 90);
      c.fillStyle = ink;
      c.strokeStyle = paper;
      c.beginPath();
      c.moveTo(at.x - w, y);
      c.lineTo(at.x - w, y - h);
      c.lineTo(at.x, y - h - w * 0.9);
      c.lineTo(at.x + w, y - h);
      c.lineTo(at.x + w, y);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = party || house % 2 ? accent : paper;
      c.fillRect(at.x - w * 0.3, y - h * 0.7, w * 0.6, w * 0.6);
    }
    c.globalAlpha = 1;
  }
  /** As boias marcam o fim de cada trecho, e acendem quando o barco passa. */
  function buoy(leg: number, see: ReturnType<typeof placer>, hidden: (spot: Spot, wide: number) => boolean, { trip, light, dawn }: Scene, { ink, paper, accent }: Ink, now: number) {
    const { chart } = trip!;
    const y = leg * LEG;
    const spot = { x: chart.way[y / 5] + (leg % 2 ? 6 : -6), y };
    const at = see(spot);
    if (at.away < 1.5 || at.away > 90 || hidden(spot, 0)) return;
    const passed = trip!.leg >= leg;
    const lit = Math.max(litBy(chart, light, spot), passed ? 0.8 : 0, dawn, clamp(1 - at.away / 12));
    if (lit < 0.05) return;
    const size = at.zoom;
    const tilt = still ? 0 : Math.sin(now * 1.3 + leg) * 0.12;
    c.save();
    c.globalAlpha = lit;
    c.translate(at.x, height - at.y);
    c.rotate(tilt);
    c.fillStyle = ink;
    c.strokeStyle = paper;
    c.lineWidth = clamp(size * 0.08, 1, 3);
    c.beginPath();
    c.moveTo(-size * 0.8, 0);
    c.lineTo(-size * 0.25, -size * 2);
    c.lineTo(size * 0.25, -size * 2);
    c.lineTo(size * 0.8, 0);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = passed ? accent : paper;
    c.beginPath();
    c.arc(0, -size * 2.3, size * 0.32, 0, 7);
    c.fill();
    c.restore();
  }
  /** A proa, a vela, o lampião e quem veio junto. */
  function hull({ crew, sail, party, trip }: Scene, ink: Ink, low: number, now: number, flash: number) {
    const unit = Math.min(width * 0.5, (height - low) * 0.42);
    // O casco continua por baixo dos botões, até o pé da tela.
    const keel = Math.max(0.5, (low + unit * 0.3) / unit) * unit;
    const beam = unit * (0.86 + Math.max(0, keel / unit - 0.5) * 0.06);
    const sway = still ? 0 : Math.sin(now * 1.1) * 0.012;
    const gust = windOf(trip!.chart, trip!.time).now;
    c.save();
    c.translate(width / 2, height - low + unit * 0.1);
    c.rotate(roll * 0.5 + sway + (gust && sail ? gust.to * 0.09 : 0));
    c.translate(0, still ? 0 : Math.sin(now * 1.7) * unit * 0.012);
    c.lineWidth = Math.max(1.4, unit * 0.012);
    c.lineJoin = "round";
    // A vela: só as costuras, para não tapar o mar.
    c.strokeStyle = ink.paper;
    c.globalAlpha = 0.85;
    if (sail) {
      const full = unit * (0.5 + Math.min(1, trip!.boat.v / 3) * 0.2 + (still ? 0 : Math.sin(now * 2.1) * 0.015));
      const topY = -height;
      c.beginPath();
      c.moveTo(0, -unit * 0.62);
      c.quadraticCurveTo(full * 1.5, -unit * 0.9, full * 1.3, topY);
      c.moveTo(0, -unit * 0.62);
      c.lineTo(unit * 0.24, topY);
      for (let seam = 1; seam < 5; seam++) {
        const y = -unit * (0.62 + seam * 0.34);
        const from = (unit * 0.24 * (y + unit * 0.62)) / (topY + unit * 0.62);
        c.moveTo(from, y);
        c.quadraticCurveTo(from + full * 0.5, y + unit * 0.06, full * (0.72 + seam * 0.14), y - unit * 0.06);
      }
      c.globalAlpha = 0.5;
      c.stroke();
    }
    c.globalAlpha = 1;
    const side = (way: number) => {
      c.beginPath();
      c.moveTo(0, -unit * 0.66);
      c.bezierCurveTo(way * unit * 0.3, -unit * 0.52, way * unit * 0.72, -unit * 0.2, way * beam, keel);
      c.lineTo(0, keel);
      c.closePath();
      c.fillStyle = ink.ink;
      c.fill();
      c.beginPath();
      c.moveTo(0, -unit * 0.66);
      c.bezierCurveTo(way * unit * 0.3, -unit * 0.52, way * unit * 0.72, -unit * 0.2, way * beam, keel);
      c.moveTo(0, -unit * 0.56);
      c.bezierCurveTo(way * unit * 0.26, -unit * 0.44, way * unit * 0.62, -unit * 0.16, way * (beam - unit * 0.11), keel);
      c.stroke();
      c.globalAlpha = 0.55;
      c.beginPath();
      for (let plank = 1; plank < 5; plank++) {
        c.moveTo(way * unit * 0.02, -unit * (0.5 - plank * 0.05));
        c.quadraticCurveTo(way * unit * (0.16 * plank - 0.04), -unit * (0.3 - plank * 0.03), way * unit * (0.165 * plank), keel);
      }
      c.stroke();
      c.globalAlpha = 1;
    };
    side(-1);
    side(1);
    // O lampião na proa.
    const glow = 0.5 + flash * 0.5;
    const spread = c.createRadialGradient(0, -unit * 0.72, 0, 0, -unit * 0.72, unit * (0.3 + flash * 0.9));
    spread.addColorStop(0, `rgb(255 226 160 / ${0.5 * glow})`);
    spread.addColorStop(1, "rgb(255 226 160 / 0)");
    c.fillStyle = spread;
    c.fillRect(-unit * 1.3, -unit * 2, unit * 2.6, unit * 2.6);
    c.fillStyle = flash > 0.05 ? "#fff6dc" : ink.accent;
    c.strokeStyle = ink.paper;
    c.beginPath();
    c.roundRect(-unit * 0.035, -unit * 0.77, unit * 0.07, unit * 0.1, unit * 0.02);
    c.fill();
    c.stroke();
    if (!sail) {
      // Vela baixa: o pano dobrado na proa.
      c.fillStyle = ink.ink;
      c.beginPath();
      c.ellipse(0, -unit * 0.4, unit * 0.22, unit * 0.055, 0, 0, 7);
      c.fill();
      c.stroke();
      c.beginPath();
      for (const x of [-0.12, 0, 0.12]) {
        c.moveTo(unit * x, -unit * 0.45);
        c.lineTo(unit * (x + 0.02), -unit * 0.35);
      }
      c.stroke();
    }
    // Quem veio junto se acomoda dos dois lados, e deixa o meio livre.
    crew.forEach((beast, at) => {
      const way = at % 2 ? 1 : -1;
      const row = Math.floor(at / 2);
      crewAt[at] ??= now;
      const age = clamp((now - crewAt[at]) / 0.7);
      const jump = Math.sin(age * Math.PI) * unit * 0.5;
      const hop = party && !still ? Math.abs(Math.sin(now * 4 + at)) * unit * 0.05 : 0;
      const [x, y] = [way * unit * (0.24 + row * 0.15), unit * (-0.2 + row * 0.16)];
      const size = unit * (0.24 + row * 0.03) * (0.4 + age * 0.6);
      drawBeast(c, beast, x + (1 - age) * way * unit * 0.6, y - jump - hop, size, ink, still ? 0 : now + at * 1.7, way > 0);
    });
    c.restore();
  }

  const unsize = onSize(host, (w, h) => {
    [width, height] = [w, h];
    resize();
  });
  const loop = createLoop({
    levels: 3,
    heavy: true,
    onLevel(level) {
      share = [1, 0.75, 0.55][level] ?? 0.55;
      resize();
    },
    step(seconds, ms) {
      const now = ms / 1000;
      const scene = step(seconds, now);
      if (!scene.trip || !width) return;
      const { boat } = scene.trip;
      crewAt.length = Math.min(crewAt.length, scene.crew.length);
      run += boat.v * seconds;
      const spin = seconds ? (boat.h - last.h) / seconds : 0;
      last = { h: boat.h };
      roll += (clamp(spin * 0.12, -0.16, 0.16) - roll) * Math.min(1, seconds * 3);
      draw(scene, now);
    },
  });
  return {
    paint: (next: Paint) => void (colours = next),
    stop() {
      loop.stop();
      unsize();
      sheet.stop();
      back.remove();
      front.remove();
    },
  };
}
export type SeaView = ReturnType<typeof mountSea>;
