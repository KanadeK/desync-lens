import assert from "node:assert/strict";
import test from "node:test";

import { createRng } from "../src/rng.js";

test("seeded RNG is deterministic and bounded", () => {
  const first = createRng("same-seed");
  const second = createRng("same-seed");
  const valuesA = Array.from({ length: 8 }, () => first.next());
  const valuesB = Array.from({ length: 8 }, () => second.next());
  assert.deepEqual(valuesA, valuesB);
  assert.ok(valuesA.every((value) => value >= 0 && value < 1));
  const integer = first.integer(3, 7);
  assert.ok(integer >= 3 && integer <= 7);
  assert.ok(Number.isInteger(first.state));
  assert.throws(() => first.integer(5, 2), /inclusive range/);
});
