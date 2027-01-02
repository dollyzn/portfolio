import assert from "node:assert/strict";
import { test } from "node:test";
import { arrival, createMatch, CUE, dice, GOAL, longOf, readMail, roomOf, windowOf, type Event, type Mail, type Match, type RivalId } from "./game.ts";
import { createSwing } from "./swing.ts";

const TICK = 1 / 60;
/** Uma pessoa com a mão firme assim, em segundos, jogando até o fim. */
function play(rival: RivalId, seed: number, steady: number) {
  const next = dice(seed * 77 + 5);
  const shaky = () => (next() + next() + next() + next() - 2) * 1.73 * steady;
  const events: Event[] = [];
  const match = createMatch({ rival, seed, onEvent: (event) => events.push(event) });
  let plan: number | null = null;
  let seen = 0;
  let now = 0;
  for (; now < 600 && match.phase !== "over"; now += TICK) {
    match.step(now);
    const { ball } = match;
    if (ball?.from === 1 && ball.n !== seen) [seen, plan] = [ball.n, arrival(ball) + shaky()];
    if (match.phase === "serve" && match.server === 0) match.swing(now);
    else if (plan !== null && now >= plan) {
      match.swing(plan);
      plan = null;
    }
  }
  const rallies = events.flatMap((event) => (event.kind === "point" ? [event.rally] : []));
  return { match, events, now, won: match.score[0] > match.score[1], rallies };
}
const many = (rival: RivalId, steady: number, count = 160) => {
  const games = Array.from({ length: count }, (_, at) => play(rival, at + 3, steady));
  return { wins: games.filter(({ won }) => won).length / count, longest: Math.max(...games.flatMap(({ rallies }) => rallies)), mean: games.flatMap(({ rallies }) => rallies).reduce((sum, one) => sum + one, 0) / games.flatMap(({ rallies }) => rallies).length, time: games.reduce((sum, { now }) => sum + now, 0) / count, done: games.every(({ match }) => Math.max(...match.score) === GOAL) };
};

test("no tempo certo a bola volta; cedo ou tarde demais, o ponto é do outro", () => {
  const log: Event[] = [];
  const match = createMatch({ rival: null, first: false, seed: 1, onEvent: (event) => log.push(event) });
  match.hear({ t: "hello", n: 0, score: [0, 0], server: 0, over: false }, 0);
  match.hear({ t: "hit", n: 1, at: 10, long: 1.5, lane: 0, touch: "serve" }, 10.05);
  // Mexer a mão enquanto a bola ainda está longe não gasta a vez.
  assert.equal(match.swing(10.6), null);
  assert.equal(match.swing(11.51), "hit");
  assert.equal(match.ball!.touch, "perfect");
  match.hear({ t: "hit", n: 3, at: 13, long: 1.4, lane: 0.2, touch: "good" }, 13.1);
  assert.equal(match.swing(14.05), "whiff");
  // Uma raquetada por bola: sair batendo sem parar não salva ninguém.
  assert.equal(match.swing(14.4), null);
  match.step(14.4 + roomOf(1, 0) + 0.3);
  assert.deepEqual(match.score, [0, 1]);
  assert.equal(log.filter(({ kind }) => kind === "point").length, 1);
});

test("quem bate cedo manda para um lado, quem bate tarde manda para o outro", () => {
  for (const [late, side] of [[-0.12, -1], [0.12, 1]] as const) {
    const match = createMatch({ rival: null, first: false, seed: 1, onEvent() {} });
    match.hear({ t: "hello", n: 0, score: [0, 0], server: 0, over: false }, 0);
    match.hear({ t: "hit", n: 1, at: 0, long: 1.5, lane: 0, touch: "serve" }, 0);
    match.swing(1.5 + late);
    assert.equal(Math.sign(match.ball!.lane), side);
    assert.equal(match.ball!.touch, "good");
  }
});

test("a troca acelera e aperta, e o acerto perfeito é mais rápido", () => {
  assert.ok(longOf(0, "good") > longOf(8, "good") && longOf(40, "perfect") > 0.8);
  assert.ok(roomOf(0, 0) > roomOf(12, 0) && roomOf(40, 0) > 0.065 && roomOf(3, 1) > roomOf(3, 0) * 1.3);
  assert.ok(longOf(3, "perfect") < longOf(3, "good") && longOf(3, "soft") > longOf(3, "good"));
});

test("quem tem ritmo ganha de quase todos, quem começa agora faz pontos, e nenhum jogo demora", () => {
  const [good, new_] = [0.066, 0.1];
  const table = Object.fromEntries((["lurdes", "tonho", "wall"] as const).map((rival) => [rival, { good: many(rival, good), fresh: many(rival, new_) }]));
  const told = JSON.stringify(table);
  assert.ok(Object.values(table).every(({ good, fresh }) => good.done && fresh.done), told);
  assert.ok(table.lurdes.good.wins > 0.6, told);
  assert.ok(table.lurdes.good.wins > table.tonho.good.wins && table.tonho.good.wins > table.wall.good.wins, told);
  assert.ok(table.wall.good.wins > 0.15 && table.wall.good.wins < 0.6, told);
  assert.ok(table.lurdes.fresh.wins > 0.2, told);
  assert.ok(table.lurdes.good.mean > 3 && table.wall.good.mean > table.lurdes.good.mean, told);
  assert.ok(Object.values(table).every(({ good }) => good.time < 230), told);
});

/** Dois aparelhos com os recados atrasando e, às vezes, repetidos. Os dois dividem o mesmo relógio. */
function duel(seed: number, delay: number, jitter: number, { cut = false } = {}) {
  const next = dice(seed);
  const wires: { to: 0 | 1; at: number; mail: Mail }[] = [];
  let now = 0;
  const post = (to: 0 | 1) => (mail: Mail) => {
    const copies = next() < 0.1 ? 2 : 1;
    // Recados certos chegam na ordem, mesmo atrasados.
    const after = Math.max(now + delay + next() * jitter, ...wires.filter((one) => one.to === to).map(({ at }) => at));
    for (let copy = 0; copy < copies; copy++) wires.push({ to, at: after + copy * 0.001, mail });
  };
  const log: Event[][] = [[], []];
  const sides = [0, 1].map((side) => createMatch({ rival: null, first: side === 0, seed: seed + side, onEvent: (event) => log[side].push(event), send: post(side ? 0 : 1) })) as [Match, Match];
  for (const side of sides) side.hello();
  const plans: (number | null)[] = [null, null];
  const seen = [0, 0];
  let down = 0;
  let back = false;
  const hits: number[] = [];
  for (; now < 400 && !(sides[0].phase === "over" && sides[1].phase === "over"); now += TICK) {
    if (cut && !down && sides[0].score[0] + sides[0].score[1] >= 3) {
      // Cai no meio de um ponto, perde o que estava no fio e volta dois segundos depois.
      down = now + 2;
      wires.length = 0;
    }
    if (down && now < down) continue;
    if (down && !back) {
      back = true;
      for (const side of sides) side.hello();
    }
    for (const one of wires.filter(({ at }) => at <= now).sort((a, b) => a.at - b.at)) {
      wires.splice(wires.indexOf(one), 1);
      sides[one.to].hear(readMail(JSON.parse(JSON.stringify(one.mail)))!, now);
    }
    sides.forEach((side, at) => {
      side.step(now);
      if (side.ball?.from === 1 && side.ball.n !== seen[at]) {
        seen[at] = side.ball.n;
        plans[at] = arrival(side.ball) + (next() + next() - 1) * 0.16;
        // A bola nunca chega antes de dar tempo de ouvir.
        hits.push(arrival(side.ball) - now);
      }
      if (side.phase === "serve" && side.server === 0) side.swing(now);
      else if (plans[at] !== null && now >= plans[at]!) {
        side.swing(now);
        plans[at] = null;
      }
    });
  }
  return { sides, log, now, hits };
}

test("dois aparelhos contam o mesmo placar, com atraso e recado repetido", () => {
  for (const [delay, jitter] of [[0.01, 0.01], [0.09, 0.08], [0.3, 0.25]] as const)
    for (let seed = 1; seed <= 12; seed++) {
      const { sides, now, hits } = duel(seed, delay, jitter);
      const [[a, b], [c, d]] = sides.map(({ score }) => score);
      assert.ok(a === d && b === c && Math.max(a, b) === GOAL, `${delay}/${seed}: ${a}-${b} e ${c}-${d} em ${now} ${JSON.stringify(sides.map((one) => [one.phase, one.server, one.ball, one.rally]))}`);
      assert.ok(Math.min(...hits) > 0.45, `${delay}/${seed}: só ${Math.min(...hits)} s para reagir`);
    }
});

test("uma queda no meio do ponto não muda o placar, e o jogo termina igual dos dois lados", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { sides, now } = duel(seed, 0.06, 0.05, { cut: true });
    const [[a, b], [c, d]] = sides.map(({ score }) => score);
    assert.ok(a === d && b === c && Math.max(a, b) === GOAL, `${seed}: ${a}-${b} e ${c}-${d} em ${now} ${JSON.stringify(sides.map((one) => [one.phase, one.server, one.ball, one.rally]))}`);
  }
});

test("recado sem sentido não entra no jogo", () => {
  for (const raw of [null, 3, {}, { t: "hit", n: 1 }, { t: "hit", n: 1, at: 1, long: 99, lane: 0, touch: "good" }, { t: "hit", n: 1, at: 1, long: 1, lane: 0, touch: "nada" }, { t: "hello", n: 1, score: [1, 99], server: 0 }, { t: "miss", n: -1, at: 1 }, { t: "miss", n: 1.5, at: 1 }]) assert.equal(readMail(raw), null);
  assert.deepEqual(readMail({ t: "miss", n: 4, at: 2, extra: "x" }), { t: "miss", n: 4, at: 2 });
});

test("um virar de punho é uma batida só; tremer, andar e ajeitar a mão não são", () => {
  const feed = (shape: (at: number) => [push: number, turn: number], seconds: number) => {
    const swing = createSwing();
    const hits: number[] = [];
    for (let at = 0; at < seconds; at += 1 / 60) {
      const [push, turn] = shape(at);
      if (swing({ push, turn, at })) hits.push(at);
    }
    return hits;
  };
  const bump = (at: number, from: number, long: number) => (at > from && at < from + long ? Math.sin(((at - from) / long) * Math.PI) : 0);
  // O braço vai e volta: a volta não é outra batida.
  const flick = feed((at) => [bump(at, 1, 0.18) * 9 + bump(at, 1.22, 0.2) * 7, bump(at, 1, 0.2) * 260], 2);
  assert.equal(flick.length, 1);
  assert.ok(flick[0] - 1 < 0.09, `${flick[0]}`);
  assert.equal(feed((at) => [0, bump(at, 0.5, 0.25) * 330], 1.5).length, 1);
  assert.equal(feed((at) => [1.4 + Math.sin(at * 12) * 1.3, 40 + Math.sin(at * 9) * 30], 10).length, 0);
  assert.equal(feed((at) => [bump(at, 1, 0.8) * 3, bump(at, 1, 0.8) * 90], 3).length, 0);
  assert.equal(feed((at) => [bump(at % 1, 0.2, 0.18) * 9, 0], 5).length, 5);
});

/** Um braço de verdade: ele se arma, bate e volta. `aim` é quando ele quer acertar, e `power` é a força do gesto. */
function arm(steady: number, power: number, seed: number) {
  const next = dice(seed * 31 + 3);
  const shaky = () => (next() + next() + next() + next() - 2) * 1.73 * steady;
  const match = createMatch({ rival: "lurdes", seed, loose: () => true, onEvent() {} });
  let now = 0;
  const swing = createSwing({ near: () => match.near(now), onSwing: (at) => match.swing(at) !== null });
  const bump = (from: number, long: number) => (now > from && now < from + long ? Math.sin(((now - from) / long) * Math.PI) : 0);
  let [seen, aim, balls, hits, loud] = [0, -9, 0, 0, -9];
  for (; now < 400 && match.phase !== "over"; now += 1 / 60) {
    match.step(now);
    const { ball } = match;
    if (ball?.from === 1 && ball.n !== seen) [seen, aim, balls] = [ball.n, arrival(ball) + shaky(), balls + 1];
    if (match.phase === "serve" && match.server === 0 && now > loud + 1.2) [loud, aim] = [now, now + 0.5];
    const before = match.rally;
    const served = match.phase === "serve";
    // Arma o braço 0,35 s antes, bate em volta da hora e volta ao lugar.
    swing({ push: 1 + (bump(aim - 0.4, 0.22) * 4 + bump(aim - 0.06, 0.16) * 9 + bump(aim + 0.16, 0.24) * 6) * (served ? 1 : power), turn: 25 + (bump(aim - 0.4, 0.26) * 120 + bump(aim - 0.06, 0.2) * 260 + bump(aim + 0.16, 0.3) * 150) * (served ? 1 : power), at: now });
    if (!served && match.rally > before && match.ball?.from === 0) hits++;
  }
  return hits / balls;
}
const mean = (steady: number, power: number) => Array.from({ length: 40 }, (_, at) => arm(steady, power, at + 1)).reduce((sum, one) => sum + one, 0) / 40;

test("com o celular na mão, armar o braço não gasta a vez, e gesto fraco ou fora do tempo ainda devolve a bola", () => {
  const told = { firm: mean(0.05, 1), weak: mean(0.05, 0.5), loose: mean(0.1, 1), lost: mean(0.22, 1) };
  assert.ok(told.firm > 0.9 && told.weak > 0.8 && told.loose > 0.75 && told.lost < 0.93, JSON.stringify(told));
  for (const rally of [0, 5, 30]) {
    const room = roomOf(rally, 0);
    const [early, late] = windowOf(room, true);
    assert.ok(early > room && late > early && windowOf(room, false)[1] === room);
  }
  const match = createMatch({ rival: null, first: false, seed: 1, loose: () => true, onEvent() {} });
  match.hear({ t: "hello", n: 0, score: [0, 0], server: 0, over: false }, 0);
  for (let n = 1; n < 24; n += 2) {
    match.hear({ t: "hit", n, at: n * 2, long: 1, lane: 0, touch: n > 1 ? "good" : "serve" }, n * 2);
    if (n < 23) match.swing(n * 2 + 1);
  }
  // Na troca longa a folga é curta: a primeira mexida cedo passa em branco, a segunda já é erro.
  const [early] = windowOf(roomOf(match.rally, 0), true);
  assert.equal(match.swing(47 - early - 0.14), null);
  assert.equal(match.swing(47 - early - 0.01), "whiff");
});

test("o aviso na mão vem sempre depois do quique, e a vibração não conta como batida", () => {
  for (let rally = 0; rally < 60; rally++) for (const touch of ["soft", "good", "perfect"] as const) assert.ok(longOf(rally, touch) * 0.38 > CUE + 0.03);
  const swing = createSwing({ near: () => true, shaken: () => 1 });
  let hits = 0;
  for (let at = 0; at < 1.6; at += 1 / 60) if (swing({ push: at > 1 && at < 1.06 ? 6 : 0.4, turn: 12, at })) hits++;
  assert.equal(hits, 0);
});
