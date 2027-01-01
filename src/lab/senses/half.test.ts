import assert from "node:assert/strict";
import { test } from "node:test";
import { unpackHalf } from "./half.ts";

test("remonta os pesos guardados em meia precisão e não mexe no resto", () => {
  // Um arquivo de 20 bytes: 3 comuns, dois pesos, 9 comuns. Os comuns somam 12.
  const plain = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const head = new Uint8Array(new Uint32Array([20, 1, 12, 4, 8]).buffer);
  // 1,5 e -2, no formato de 16 bits.
  const packed = Uint8Array.from([...head, ...plain, 0x00, 0x3e, 0x00, 0xc0]);
  const out = unpackHalf(packed);
  assert.deepEqual([...out.subarray(0, 4)], plain.slice(0, 4));
  assert.deepEqual([...new Float32Array(out.buffer.slice(4, 12))], [1.5, -2]);
  assert.deepEqual([...out.subarray(12)], plain.slice(4));
});
