import assert from "node:assert/strict";
import { test } from "node:test";
import { Robot, WAYS, type State } from "./robot.ts";

/** Deixa o tempo correr até a condição valer. As esperas do robô são promessas: cada passo dá a vez para elas. */
async function until(robot: Robot, done: (state: State) => boolean) {
  for (let step = 0; step < 6000; step++) {
    if (done(robot.state)) return;
    robot.tick(50);
    await new Promise(setImmediate);
  }
  assert.fail("não chegou lá");
}
const ended = (state: State) => state.status === "done";
const states = (robot: Robot) => robot.state.bills.map((bill) => bill.state);
const logged = (robot: Robot) => robot.state.log.map((entry) => entry.key);

test("sozinho, lança as quatro e para", async () => {
  const robot = new Robot();
  robot.start();
  await until(robot, ended);
  assert.deepEqual(states(robot), ["done", "done", "done", "done"]);
  assert.equal(robot.state.say.key, "end.clean");
});

test("com o portal fora do ar, espera mais a cada tentativa e continua", async () => {
  const robot = new Robot();
  robot.start();
  robot.disturb("portal");
  await until(robot, (state) => state.log.some((entry) => entry.key === "up"));
  // A primeira fatura já estava aberta: quem encontra o portal fora é a segunda.
  assert.deepEqual(robot.state.log.filter((entry) => entry.key === "down").map((entry) => entry.values?.seconds), [2, 4]);
  await until(robot, ended);
  assert.deepEqual(states(robot), ["done", "done", "done", "done"]);
});

test("valor diferente não é lançado: espera a pessoa, e segue com as outras", async () => {
  const robot = new Robot();
  robot.start();
  robot.disturb("value");
  await until(robot, ended);
  assert.deepEqual(states(robot), ["person", "done", "done", "done"]);
  assert.equal(robot.state.bills[0].saved, undefined);
  assert.equal(robot.state.say.key, "end.waiting");

  robot.decide(0, true);
  await until(robot, ended);
  assert.equal(robot.state.bills[0].state, "done");
  assert.equal(robot.state.form.amount, "9.999,00");
  assert.equal(robot.state.say.key, "end.saved");
});

test("devolvida, a fatura nunca chega ao ERP", async () => {
  const robot = new Robot();
  robot.start();
  robot.disturb("value");
  await until(robot, ended);
  robot.decide(0, false);
  assert.equal(robot.state.status, "done");
  assert.equal(robot.state.bills[0].state, "returned");
  assert.equal(robot.state.bills[0].saved, undefined);
});

test("com um aviso na frente, para, fecha e digita o campo de novo", async () => {
  const robot = new Robot();
  robot.start();
  await until(robot, (state) => (state.form.cnpj?.length ?? 0) > 5);
  robot.disturb("popup");
  await until(robot, (state) => state.popup);
  const before = robot.state.form.cnpj;
  await until(robot, (state) => !state.popup);
  assert.equal(robot.state.form.cnpj, before);
  await until(robot, (state) => state.foot === "saved");
  assert.equal(robot.state.form.cnpj, robot.state.bill!.cnpj);
  assert.ok(logged(robot).includes("retype"));
});

test("sem energia depois de gravar, não lança duas vezes", async () => {
  const robot = new Robot();
  robot.start();
  await until(robot, (state) => state.foot === "saved");
  robot.disturb("kill");
  await until(robot, (state) => state.power === "off");
  await until(robot, (state) => state.power === "on");
  await until(robot, (state) => state.bills[0].state === "done");
  assert.ok(logged(robot).includes("found"));
  assert.equal(robot.state.log.filter((entry) => entry.key === "saved").length, 0);
});

test("sem energia no meio da digitação, procura a nota antes de lançar", async () => {
  const robot = new Robot();
  robot.start();
  await until(robot, (state) => state.form.number !== undefined);
  robot.disturb("kill");
  await until(robot, (state) => state.bills[0].state === "done");
  const story = logged(robot);
  assert.deepEqual(story.slice(story.indexOf("resumed")).slice(0, 3), ["resumed", "missing", "saved"]);
});

test("tudo ao mesmo tempo, na última fatura: chega mais trabalho e ele dá conta", async () => {
  const robot = new Robot();
  robot.start();
  await until(robot, (state) => Boolean(state.bills[3].saved));
  for (const way of WAYS) robot.disturb(way);
  await until(robot, ended);
  assert.deepEqual(robot.state.armed, []);
  assert.ok(robot.state.bills.length > 4);
  assert.equal(states(robot).filter((state) => state === "person").length, 1);
  assert.ok(states(robot).every((state) => state === "person" || state === "done"));
});

test("pausado, o tempo não passa; começar de novo larga o que estava fazendo", async () => {
  const robot = new Robot();
  robot.start();
  await until(robot, (state) => state.clock > 3);
  robot.toggle();
  const { clock } = robot.state;
  for (let step = 0; step < 100; step++) robot.tick(50);
  assert.equal(robot.state.clock, clock);

  robot.start("again");
  assert.equal(robot.state.clock, 0);
  await until(robot, ended);
  assert.deepEqual(states(robot), ["done", "done", "done", "done"]);
});
