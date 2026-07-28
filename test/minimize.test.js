import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import test from "node:test";

import { minimizeFromPaths, minimizeInputs } from "../src/minimize.js";

const FIXTURE = resolve("examples", "asteroid-patrol");

test("minimize produces a 1-minimal two-pulse reproducer", async () => {
  const result = await minimizeFromPaths({
    baselineAdapterPath: join(FIXTURE, "reference.mjs"),
    candidateAdapterPath: join(FIXTURE, "buggy.mjs"),
    inputsPath: join(FIXTURE, "inputs.json"),
    seed: 404,
    createdAt: "2026-07-28T00:00:00.000Z",
  });
  assert.deepEqual(result.retainedTicks, [0, 3]);
  assert.equal(result.oneMinimal, true);
  assert.equal(result.comparison.summary.firstDivergenceTick, 3);
  assert.ok(result.attempts > 2);
  assert.equal(result.inputs[1].fire, false);
  assert.equal(result.inputs[0].fire, true);
});

test("minimize fails loudly when the adapters do not diverge", async () => {
  const adapter = {
    name: "same",
    neutralInput: {},
    create: () => ({ value: 0 }),
    step: ({ state }) => state,
  };
  await assert.rejects(
    () =>
      minimizeInputs({
        baselineAdapter: adapter,
        candidateAdapter: adapter,
        inputs: [{ action: true }],
      }),
    /do not diverge/,
  );
});
