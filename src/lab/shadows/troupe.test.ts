import assert from "node:assert/strict";
import { test } from "node:test";
import { SOLO } from "./hands.ts";
import { SCENES } from "./mood.ts";
import { createTale, type Cue } from "./tales.ts";
import { createTroupe, feels, MOST, type Palm, type World } from "./troupe.ts";

const seeded = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const WORLD: World = { palms: [], rain: 0, night: 0, width: 900, perches: [{ x: 700, y: 300 }] };
const palm = (more: Partial<Palm>): Palm => ({ x: 0, y: 60, speed: 0, kind: "open", still: 1, ...more });
type Made = ReturnType<typeof createTroupe>;
const run = (troupe: Made, long: number, world: Partial<World> = {}, each?: () => void) => {
  const told: string[] = [];
  for (let spent = 0; spent < long; spent += 1 / 60) {
    for (const { what, who } of troupe.tick(1 / 60, { ...WORLD, ...world })) told.push(`${what} ${who.beast}`);
    each?.();
  }
  return told;
};

test("solto no ar, o bicho cai no chão e passa a viver sozinho", () => {
  const troupe = createTroupe(seeded());
  const rabbit = troupe.add("rabbit", 400, 260, 1);
  assert.ok(run(troupe, 1.5).includes("land rabbit"));
  assert.equal(rabbit.y, 0);
  const from = rabbit.x;
  let far = 0;
  run(troupe, 20, {}, () => (far = Math.max(far, Math.abs(rabbit.x - from))));
  assert.ok(far > 40);
});
test("quem voa não cai", () => {
  const troupe = createTroupe(seeded());
  const bird = troupe.add("bird", 400, 260, 1);
  run(troupe, 0.6);
  assert.ok(bird.y > 120);
});
test("o cachorro persegue o coelho, o coelho foge, e depois viram amigos", () => {
  assert.equal(feels("rabbit", "dog", 0), "fear");
  assert.equal(feels("rabbit", "dog", 3), "greet");
  const moods = new Set<string>();
  const troupe = createTroupe(seeded(5));
  const [dog, rabbit] = [troupe.add("dog", 300, 0, 1), troupe.add("rabbit", 480, 0, 1)];
  run(troupe, 60, {}, () => moods.add(`${dog.beast} ${dog.mood}`).add(`${rabbit.beast} ${rabbit.mood}`));
  assert.ok(moods.has("dog chase") && moods.has("rabbit flee"), [...moods].join(", "));
});
test("carinho devagar é carinho; mão brusca assusta o medroso e não assusta o boi", () => {
  const troupe = createTroupe(seeded());
  const [rabbit, ox] = [troupe.add("rabbit", 200, 0, 1), troupe.add("ox", 640, 0, 1)];
  run(troupe, 1.4);
  run(troupe, 1, {}, () => undefined);
  const near = (one: { x: number }) => [palm({ x: one.x, y: 90, speed: 40 })];
  for (let spent = 0; spent < 1.2; spent += 1 / 60) troupe.tick(1 / 60, { ...WORLD, palms: near(rabbit) });
  assert.equal(rabbit.mood, "pet");
  assert.ok(rabbit.act.eye < 0.3);
  for (let spent = 0; spent < 3; spent += 1 / 60) troupe.tick(1 / 60, WORLD);
  for (let tries = 0; tries < 20 && (rabbit.mood as string) !== "flee"; tries++) troupe.tick(1 / 60, { ...WORLD, palms: [palm({ x: rabbit.x, y: 90, speed: 1400 })] });
  assert.equal(rabbit.mood, "flee");
  for (let tries = 0; tries < 3; tries++) troupe.tick(1 / 60, { ...WORLD, palms: [palm({ x: ox.x, y: 120, speed: 1400 })] });
  assert.notEqual(ox.mood, "flee");
});
test("a tartaruga assustada entra no casco", () => {
  const troupe = createTroupe(seeded());
  const turtle = troupe.add("turtle", 400, 0, 1);
  run(troupe, 1.5);
  for (let tries = 0; tries < 30 && turtle.mood !== "hide"; tries++) troupe.tick(1 / 60, { ...WORLD, palms: [palm({ x: 400, y: 50, speed: 1500 })] });
  assert.equal(turtle.mood, "hide");
  run(troupe, 0.8);
  assert.ok(turtle.act.a < -0.8);
});
test("com fome, ele acha a comida, come e ela acaba", () => {
  const troupe = createTroupe(seeded());
  const dog = troupe.add("dog", 200, 0, 1);
  dog.hunger = 1;
  run(troupe, 1.5);
  troupe.feed(600, 300);
  assert.ok(run(troupe, 9).includes("eat dog"));
  assert.equal(troupe.crumbs.length, 0);
});
test("na chuva, a mão parada no alto vira abrigo", () => {
  const troupe = createTroupe(seeded());
  const rabbit = troupe.add("rabbit", 200, 0, 1);
  run(troupe, 1.5);
  run(troupe, 4, { rain: 1, palms: [palm({ x: 520, y: 240, still: 3 })] });
  assert.ok(Math.abs(rabbit.x - 520) < 130, String(rabbit.x));
});
test("com tudo quieto, dormem juntos, e a coruja fica acordada", () => {
  const troupe = createTroupe(seeded(9));
  const [ox, dog, owl] = [troupe.add("ox", 300, 0, 1), troupe.add("dog", 560, 0, 1), troupe.add("owl", 700, 200, 1)];
  let close = Infinity;
  let guard = true;
  run(troupe, 90, {}, () => {
    if (ox.mood === "sleep" && dog.mood === "sleep") close = Math.min(close, Math.abs(ox.x - dog.x));
    guard &&= owl.mood !== "sleep";
  });
  assert.ok(close < 190, String(close));
  assert.ok(guard);
});
test("a cena nunca lota, e ninguém some no meio dela", () => {
  const troupe = createTroupe(seeded());
  for (let at = 0; at < 14; at++) {
    troupe.add(SOLO[at % 6], 450, 100, 1);
    run(troupe, 6);
  }
  run(troupe, 30);
  assert.ok(troupe.actors.length <= MOST, String(troupe.actors.length));
  for (const { x } of troupe.actors) assert.ok(Number.isFinite(x));
});

const PLACES = () => ({ width: 900, nest: { x: 720, y: 280 }, moon: { x: 600, y: 380 }, shore: 660, chimney: { x: 150, y: 220 } });
const tell = (scene: (typeof SCENES)[number], visit: (troupe: Made, at: number) => void, palms: Palm[] = []) => {
  const troupe = createTroupe(seeded(13));
  const tale = createTale(scene, troupe, PLACES);
  const cues = new Set<Cue>();
  let long = 0;
  for (; long < 400 && !tale.ended; long += 1 / 60) {
    visit(troupe, long);
    troupe.tick(1 / 60, { ...WORLD, rain: tale.mood.rain, palms });
    tale.tick(1 / 60, palms).forEach((cue) => cues.add(cue));
    for (const prop of tale.props) assert.ok(Number.isFinite(prop.x) && Number.isFinite(prop.y), `${scene} ${prop.kind}`);
  }
  return { tale, long, cues, troupe };
};
test("sem nenhum bicho, as três histórias acham outro caminho e terminam", () => {
  for (const scene of SCENES) {
    const { tale, long } = tell(scene, () => {});
    assert.ok(tale.ended, scene);
    assert.ok(long < 130, `${scene} levou ${long}`);
  }
});
test("qualquer bicho serve: as três histórias terminam com cada um deles, e mais depressa", () => {
  for (const scene of SCENES)
    for (const beast of [...SOLO, "owl", "crab", "snail"] as const) {
      let born = 0;
      const { tale, long, troupe } = tell(scene, (here, at) => {
        if (at >= born * 9 + 2 && born < 12) here.add(beast, 300 + born++ * 40, 120, 1);
      });
      assert.ok(tale.ended, `${scene} ${beast}`);
      assert.ok(long < 120, `${scene} ${beast} levou ${long}`);
      assert.ok(troupe.actors.every(({ cast }) => !cast), `${scene} ${beast} prendeu alguém`);
      assert.ok(!tale.path.includes("sozinho") && !tale.path.includes("gatinho"), `${scene} ${beast}: ${tale.path}`);
    }
});
test("a história segue se quem ajudava sumir no meio", () => {
  for (const scene of SCENES) {
    const { tale } = tell(scene, (troupe, at) => {
      if (Math.abs((at % 7) - 2) < 1 / 120) troupe.add("dog", 400, 60, 1);
      if (Math.abs((at % 7) - 5) < 1 / 120) troupe.clear();
    });
    assert.ok(tale.ended, scene);
  }
});
test("a mão parada sobre o filhote serve de telhado, e sobre o ovo, de ninho", () => {
  assert.ok(tell("forest", () => {}, [palm({ x: 900 * 0.58, y: 130, still: 9 })]).tale.path.includes("mão"));
  assert.ok(tell("sea", () => {}, [palm({ x: 900 * 0.3, y: 60, still: 9 })]).tale.path.includes("calor da mão"));
});
test("soltos no mesmo lugar, eles abrem espaço e cada vulto se lê", () => {
  for (const seed of [3, 7, 11, 19]) {
    const troupe = createTroupe(seeded(seed));
    for (const beast of ["ox", "rabbit", "giraffe", "dog"] as const) {
      troupe.add(beast, 520, 90, 1);
      run(troupe, 0.4, { width: 1500 });
    }
    // Quanto do tempo dois estão quase um em cima do outro, parados.
    let piled = 0;
    let seen = 0;
    run(troupe, 4, { width: 1500 });
    run(troupe, 30, { width: 1500 }, () => {
      const still = troupe.actors.filter(({ speed, mood }) => speed < 12 && mood === "idle");
      seen++;
      if (still.some((one) => still.some((other) => other !== one && Math.abs(one.x - other.x) < 45))) piled++;
    });
    assert.ok(piled / seen < 0.1, `semente ${seed}: ${piled} de ${seen}`);
  }
});
