import assert from "node:assert/strict";
import { test } from "node:test";
import { SenseError, troubleOf } from "./sense.ts";

test("cada erro do navegador vira um motivo que dá para explicar", () => {
  const named = (name: string) => Object.assign(new Error(), { name });
  assert.equal(troubleOf(named("NotAllowedError")), "denied");
  assert.equal(troubleOf(named("NotFoundError")), "missing");
  assert.equal(troubleOf(named("NotReadableError")), "busy");
  assert.equal(troubleOf(new SenseError("insecure")), "insecure");
  assert.equal(troubleOf(named("OutroErro")), "failed");
  assert.equal(troubleOf(undefined), "failed");
});
