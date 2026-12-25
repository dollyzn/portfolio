import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectPose } from "./inspect.ts";

test("sai da mão, mostra os dois lados e volta para a mão", () => {
  for (const at of [-1, 0, 1, 2]) assert.deepEqual(inspectPose(at), { out: 0, pitch: 0, yaw: 0, roll: 0 });
  const poses = Array.from({ length: 101 }, (_, at) => inspectPose(at / 100));
  assert.ok(Math.max(...poses.map(({ yaw }) => yaw)) > 1.5);
  assert.ok(Math.min(...poses.map(({ yaw }) => yaw)) < -1.5);
  // Sem solavanco: nenhum giro pula de um quadro para o outro.
  for (let at = 1; at < poses.length; at++) assert.ok(Math.abs(poses[at].yaw - poses[at - 1].yaw) < 0.3, `pulo em ${at}`);
});
