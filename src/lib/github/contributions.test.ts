import assert from "node:assert/strict";
import { test } from "node:test";
import { parseContributions } from "./contributions.ts";

const page = (days: number) => {
  const cells = Array.from({ length: days }, (_, at) => {
    const date = new Date(Date.UTC(2026, 0, 1 + at)).toISOString().slice(0, 10);
    const count = at === 1 ? 1 : at === 2 ? 1234 : 0;
    const text = count === 0 ? "No contributions on" : `${count.toLocaleString("en")} contribution${count === 1 ? "" : "s"} on`;
    return `<td tabindex="0" data-ix="${at}" data-date="${date}" id="day-${at}" data-level="${at === 2 ? 4 : at === 1 ? 1 : 0}" class="day"></td><tool-tip id="t-${at}" for="day-${at}" popover="manual">${text} ${date}.</tool-tip>`;
  });
  // O GitHub manda por dia da semana, não por data.
  return cells.reverse().join("\n");
};

test("põe os dias em ordem e lê nível e contagem", () => {
  const result = parseContributions(page(370));
  assert.equal(result?.start, "2026-01-01");
  assert.equal(result?.levels.slice(0, 4), "0140");
  assert.deepEqual(result?.counts.slice(0, 4), [0, 1, 1234, 0]);
  assert.equal(result?.counts.length, 370);
});

test("recusa página incompleta ou em outro formato", () => {
  assert.equal(parseContributions(page(20)), null);
  assert.equal(parseContributions("<html>rate limited</html>"), null);
});
