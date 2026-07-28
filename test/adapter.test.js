import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import test from "node:test";

import {
  captureFromPaths,
  loadAdapter,
  readInputs,
  runAdapter,
} from "../src/adapter.js";
import { compareReplays } from "../src/compare.js";
import { validateReplay } from "../src/schema.js";

const FIXTURE = resolve("examples", "asteroid-patrol");

test("adapter capture is deterministic for a fixed seed and input stream", async () => {
  const [{ adapter }, inputData] = await Promise.all([
    loadAdapter(join(FIXTURE, "reference.mjs")),
    readInputs(join(FIXTURE, "inputs.json")),
  ]);
  const options = {
    adapter,
    inputs: inputData.inputs,
    seed: 404,
    createdAt: "2026-07-28T00:00:00.000Z",
  };
  const first = await runAdapter(options);
  const second = await runAdapter(options);
  assert.equal(first.finalHash, second.finalHash);
  assert.equal(compareReplays(first, second).match, true);
  assert.equal(validateReplay(first).ok, true);
});

test("reference and buggy adapters first diverge at tick 3", async () => {
  const inputPath = join(FIXTURE, "inputs.json");
  const common = {
    inputsPath: inputPath,
    seed: 404,
    createdAt: "2026-07-28T00:00:00.000Z",
  };
  const [baseline, candidate] = await Promise.all([
    captureFromPaths({
      adapterPath: join(FIXTURE, "reference.mjs"),
      ...common,
    }),
    captureFromPaths({
      adapterPath: join(FIXTURE, "buggy.mjs"),
      ...common,
    }),
  ]);
  const comparison = compareReplays(baseline, candidate);
  assert.equal(comparison.match, false);
  assert.equal(comparison.summary.firstDivergenceTick, 3);
  assert.equal(comparison.diagnosis.category, "mixed");
  assert.ok(
    comparison.firstDivergence.state.differences.some(
      (difference) => difference.path === "/state/ship/cooldown",
    ),
  );
});

test("adapter validation rejects missing methods and undefined results", async () => {
  await assert.rejects(
    () => loadAdapter(resolve("test", "fixtures", "invalid-adapter.mjs")),
    /must export create/,
  );
  await assert.rejects(
    () =>
      runAdapter({
        adapter: {
          create: () => ({}),
          step: () => undefined,
        },
        inputs: [{}],
      }),
    /returned undefined/,
  );
});
