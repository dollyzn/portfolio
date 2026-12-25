import assert from "node:assert/strict";
import { test } from "node:test";
import { seasonAt } from "./season.ts";

test("as festas têm começo e fim", () => {
  const at = (month: number, day: number) => seasonAt(new Date(2026, month - 1, day, 12));
  assert.equal(at(11, 30), null);
  assert.equal(at(12, 1), "natal");
  assert.equal(at(12, 27), "natal");
  assert.equal(at(12, 28), "ano-novo");
  assert.equal(at(1, 6), "ano-novo");
  assert.equal(at(1, 7), null);
  assert.equal(at(6, 24), null);
});
