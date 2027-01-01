import assert from "node:assert/strict";
import { test } from "node:test";
import { faceLine, facePieces, nobody } from "./face.ts";
import average from "./average.json" with { type: "json" };
import { REACH, sketchOf, STYLES } from "./sketch.ts";
import { adviceOf, openOf, steady, unlens } from "./steady.ts";
import { LOOKS, strokesOf } from "./strokes.ts";
import { even, lengthOf, threadOf } from "./thread.ts";
import { traitsOf, type Scene } from "./traits.ts";
import { blur, weigh } from "./weigh.ts";

const [width, height] = [160, 200];
/** Um rosto de brinquedo: uma cabeça clara em fundo escuro, com cabelo e dois olhos. */
const light = Float32Array.from({ length: width * height }, (_, at) => {
  const [x, y] = [at % width, Math.floor(at / width)];
  if (Math.hypot(x - 60, y - 90) < 6 || Math.hypot(x - 100, y - 90) < 6) return 0.1;
  if (Math.hypot(x - 80, (y - 100) * 0.8) < 48) return y < 68 ? 0.15 + 0.08 * Math.sin(x) : 0.85;
  return 0.05;
});
const mask = light.map((_, at) => (Math.hypot((at % width) - 80, (Math.floor(at / width) - 100) * 0.8) < 50 ? 1 : 0));

test("o fundo fica em branco, e o cabelo e os olhos pedem tinta", () => {
  const weights = weigh({ width, height, light, mask });
  const at = (x: number, y: number) => weights[y * width + x];
  assert.equal(at(12, 20), 0);
  assert.ok(at(80, 55) > 0.4);
  assert.ok(at(60, 90) > at(80, 110) * 3);
  const flat = blur(new Float32Array(100).fill(0.5), 10, 10, 2);
  assert.ok(flat.every((value) => Math.abs(value - 0.5) < 1e-5));
});

test("é uma linha só: passa por todos os traços e nunca salta", () => {
  const weights = weigh({ width, height, light, mask });
  let before = 0;
  for (const look of ["least", "loose", "rich", "full"] as const) {
    const strokes = strokesOf({ weights, light, width, height }, LOOKS[look]);
    assert.ok(strokes.length > 5);
    const line = threadOf(strokes, width, height, 0);
    for (let at = 2; at < line.length; at += 2) assert.ok(Math.hypot(line[at] - line[at - 2], line[at + 1] - line[at - 1]) < 1.6);
    // O meio de cada traço tem a linha por perto.
    for (const stroke of strokes) {
      const middle = (stroke.length >> 2) * 2;
      let near = Infinity;
      for (let at = 0; at < line.length; at += 2) near = Math.min(near, Math.hypot(line[at] - stroke[middle], line[at + 1] - stroke[middle + 1]));
      assert.ok(near < 3, String(near));
    }
    assert.ok(lengthOf(line) > before, "mais detalhe, mais linha");
    before = lengthOf(line);
  }
  assert.equal(threadOf([], 10, 10).length, 0);
});

test("os passos ficam iguais", () => {
  const line = even([0, 0, 10, 0, 10, 10], 1);
  assert.equal(line.length / 2, 21);
});

test("o rosto de ninguém pisca, vira e não tem buracos", () => {
  const put = (options: Parameters<typeof nobody>[0]) => {
    const at = nobody(options);
    return (index: number) => ({ x: 150 + at(index).x * 9, y: 190 + at(index).y * 9 });
  };
  const front = put({ yaw: 0, pitch: 0 });
  const shut = put({ yaw: 0, pitch: 0, shut: 1 });
  assert.ok(front(145).y - front(159).y > 6);
  assert.ok(Math.abs(shut(145).y - shut(159).y) < 1.5);
  assert.ok(put({ yaw: 0.5, pitch: 0 })(4).x > front(4).x + 10);
  assert.equal(facePieces(front).length - facePieces(shut).length, 2, "olho fechado não tem pupila");
  for (const curls of [0, 1]) for (const value of faceLine(front, { curls })) assert.ok(Number.isFinite(value));
});

/** A média dos rostos de teste: não é ninguém. De 0 a 1 na folha. */
const face = average.map(([x, y, z]) => ({ x, y, z }));
const sheet = { width: 300, height: 375 };
type Paint = { hair?: number; /** Até onde o cabelo desce. */ fall?: number; hat?: boolean; /** De que é feito o chapéu. */ cloth?: "ribs" | "folds"; /** Uma trança fina de cada lado. */ braids?: boolean; veil?: boolean; glasses?: boolean; beard?: boolean; curly?: boolean };
function scene({ hair = 0, fall = 190, hat, cloth: made, braids, veil, glasses, beard, curly }: Paint = {}): Scene {
  const make = () => new Float32Array(sheet.width * sheet.height);
  const [light, top, mask, skin, cloth, other] = [make().fill(0.7), make(), make(), make(), make(), make()];
  const spots = face.map(({ x, y }) => ({ x: x * sheet.width, y: y * sheet.height }));
  const eyes = [spots[468], spots[473]];
  for (let y = 0; y < sheet.height; y++)
    for (let x = 0; x < sheet.width; x++) {
      const at = y * sheet.width + x;
      const far = Math.hypot((x - 150) / 62, (y - 185) / 86);
      if (far < 1) mask[at] = skin[at] = 1;
      else if (Math.abs(x - 150) < 36 && y > 230 && y < 310) skin[at] = 1;
      else if (y > 300 - 20 * Math.cos((x - 150) / 60)) cloth[at] = 1;
      const shell = Math.hypot((x - 150) / (62 + hair), (y - 185) / (86 + hair));
      if ((hair || hat || veil) && shell < 1 && (y < 130 || far >= 1) && y < fall) {
        const layer = hat ? other : veil ? cloth : top;
        layer[at] = 1;
        skin[at] = mask[at] = 0;
        if (made) light[at] = 0.5 + 0.3 * Math.sin((made === "ribs" ? x : y) * 1.1);
        else if (!hat && !veil) light[at] = 0.2 + (curly ? 0.12 * Math.sin(x * 0.9) * Math.sin(y * 0.9) : 0.12 * Math.sin(x * 0.9));
      }
      if (braids && y > 170 && y < 350 && [70, 230].some((side) => Math.abs(x - side) < 5)) [top[at], skin[at], mask[at], cloth[at]] = [1, 0, 0, 0];
      if (glasses && eyes.some((eye) => Math.abs(Math.hypot(x - eye.x, (y - eye.y) * 1.2) - 21) < 2)) other[at] = 1;
      if (beard && y > spots[2].y + 3 && far < 1.05 && Math.hypot(x - 150, y - spots[13].y) > 9) light[at] = 0.22 + 0.2 * ((x * 7 + y * 13) % 5 > 2 ? 1 : 0);
    }
  return { ...sheet, light, face: spots, parts: { hair: top, face: mask, skin, cloth, other } };
}

test("lê o que cobre a cabeça, os óculos e a barba", () => {
  const kind = (paint: Paint) => traitsOf(scene(paint)).crown.kind;
  assert.equal(kind({}), "bare");
  assert.equal(kind({ hair: 30 }), "hair");
  assert.equal(kind({ hair: 30, hat: true }), "hat");
  assert.equal(kind({ hair: 30, veil: true, fall: 375 }), "veil");
  assert.ok(traitsOf(scene({ glasses: true })).glasses);
  assert.equal(traitsOf(scene({ hair: 30 })).glasses, null);
  const [clean, full] = [traitsOf(scene()).beard, traitsOf(scene({ beard: true })).beard];
  assert.ok(full.rough > 2.3 && full.chin > 0.35, JSON.stringify(full));
  assert.ok(clean.rough < 2.3 && clean.lip < 0.3, JSON.stringify(clean));
  assert.ok(traitsOf(scene({ hair: 40, curly: true })).crown.curl > traitsOf(scene({ hair: 40 })).crown.curl + 0.3);
});

test("vê de que é feito o chapéu e acha as tranças dos dois lados", () => {
  const weave = (cloth: "ribs" | "folds") => traitsOf(scene({ hair: 46, hat: true, cloth })).crown.weave;
  assert.equal(weave("ribs"), "ribs");
  assert.equal(weave("folds"), "folds");
  const braided = scene({ hair: 24, braids: true });
  const { locks } = traitsOf(braided);
  assert.ok(locks[0]?.plait && locks[1]?.plait);
  assert.deepEqual(traitsOf(scene({ hair: 24 })).locks, [null, null]);
  // A linha desce até a ponta das duas.
  const { line } = sketchOf(braided, traitsOf(braided), "least");
  for (const side of [70, 230]) {
    let low = 0;
    for (let at = 0; at < line.length; at += 2) if (Math.abs(line[at] - side) < 14) low = Math.max(low, line[at + 1]);
    assert.ok(low > 320, `lado ${side}: ${low}`);
  }
});

test("o retrato é uma linha só em qualquer rosto, e as três versões são diferentes", () => {
  for (const paint of [{}, { hair: 30 }, { hair: 45, fall: 320 }, { hair: 50, curly: true }, { hair: 30, hat: true }, { hair: 46, hat: true, cloth: "ribs" }, { hair: 46, hat: true, cloth: "folds" }, { hair: 24, braids: true }, { hair: 30, veil: true, fall: 375 }, { hair: 20, glasses: true, beard: true }] satisfies Paint[]) {
    const room = scene(paint);
    const traits = traitsOf(room);
    const drawn = STYLES.map((style) => sketchOf(room, traits, style));
    for (const { line, force } of drawn) {
      assert.equal(force.length, line.length / 2);
      for (let at = 2; at < line.length; at += 2) assert.ok(Math.hypot(line[at] - line[at - 2], line[at + 1] - line[at - 1]) < 1.6, `salto em ${at / 2} com ${JSON.stringify(paint)}`);
      assert.ok(line.every((value) => Number.isFinite(value) && value > -REACH - 5 && value < sheet.height + REACH));
    }
    assert.ok(lengthOf(drawn[0].line) < lengthOf(drawn[2].line));
  }
});

test("olho fechado sai da conta, o tremor some e o rosto fica onde estava no fim", () => {
  const shut = face.map((spot) => ({ ...spot }));
  for (const [top, low] of [[159, 145], [386, 374]]) shut[top].y = shut[low].y;
  const shaken = [0.01, -0.01, 0.02, 0].map((by, at) => face.map(({ x, y, z }, index) => ({ x: x + by + (index % 7 === at ? 0.004 : 0), y: y - by, z })));
  const calm = steady([shut, ...shaken, shut], shut);
  assert.ok(openOf(calm) > openOf(face) * 0.95);
  for (const at of [10, 61, 291, 454]) assert.ok(Math.hypot(calm[at].x - face[at].x, calm[at].y - face[at].y) < 0.004);
});

test("a câmera de perto deixa de aumentar o nariz, e o contorno do rosto não muda", () => {
  const near = unlens(face, 640, 480);
  const wide = (spots: { x: number }[], a: number, b: number) => Math.abs(spots[a].x - spots[b].x);
  assert.ok(wide(near, 48, 278) < wide(face, 48, 278));
  assert.ok(Math.abs(wide(near, 234, 454) / wide(face, 234, 454) - 1) < 0.15);
});

test("orienta a distância e a luz", () => {
  const at = (size: number) => face.map(({ x, y }) => ({ x: 0.5 + (x - 0.5) * size, y: 0.5 + (y - 0.5) * size }));
  assert.equal(adviceOf(at(2), null), "near");
  assert.equal(adviceOf(at(0.4), null), "far");
  assert.equal(adviceOf(at(1), [0.1, 0.12]), "dark");
  assert.equal(adviceOf(at(1), [0.2, 0.7]), "side");
  assert.equal(adviceOf(at(1), [0.5, 0.55]), "ready");
});
