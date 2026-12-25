import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectPose } from "./inspect.ts";

test("sai da mão, mostra os dois lados e volta para a mão", () => {
  for (const at of [-1, 0, 1, 2]) assert.deepEqual(inspectPose(at), { out: 0, pitch: 0, yaw: 0, roll: 0, spin: 0 });
  const poses = Array.from({ length: 101 }, (_, at) => inspectPose(at / 100));
  assert.ok(Math.max(...poses.map(({ yaw }) => yaw)) > 1.5);
  assert.ok(Math.min(...poses.map(({ yaw }) => yaw)) < -1.5);
  // Sem solavanco: nenhum giro pula de um quadro para o outro.
  for (let at = 1; at < poses.length; at++) assert.ok(Math.abs(poses[at].yaw - poses[at - 1].yaw) < 0.3, `pulo em ${at}`);
});

test("a faca roda na argola e termina a volta inteira", () => {
  const poses = Array.from({ length: 101 }, (_, at) => inspectPose(at / 100, true));
  assert.ok(Math.max(...poses.map(({ spin }) => spin)) > Math.PI * 5.9);
  // No fim ela está de pé outra vez: não dá tranco ao voltar para a mão.
  assert.ok(Math.abs(Math.sin(poses[99].spin)) < 0.15);
  assert.deepEqual(inspectPose(1, true).spin % (Math.PI * 2), 0);
});
