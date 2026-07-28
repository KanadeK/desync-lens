import { performance } from "node:perf_hooks";
import { join, resolve } from "node:path";

import { loadAdapter, readInputs, runAdapter } from "../src/adapter.js";
import { compareReplays } from "../src/compare.js";

const FIXTURE = resolve("examples", "asteroid-patrol");
const [{ adapter: baselineAdapter }, { adapter: candidateAdapter }, inputData] =
  await Promise.all([
    loadAdapter(join(FIXTURE, "reference.mjs")),
    loadAdapter(join(FIXTURE, "buggy.mjs")),
    readInputs(join(FIXTURE, "inputs.json")),
  ]);

const inputs = Array.from(
  { length: 1_000 },
  (_, index) => inputData.inputs[index % inputData.inputs.length],
);
const started = performance.now();
const [baseline, candidate] = await Promise.all([
  runAdapter({
    adapter: baselineAdapter,
    inputs,
    seed: 404,
    createdAt: "2026-07-28T00:00:00.000Z",
  }),
  runAdapter({
    adapter: candidateAdapter,
    inputs,
    seed: 404,
    createdAt: "2026-07-28T00:00:00.000Z",
  }),
]);
const captured = performance.now();
const comparison = compareReplays(baseline, candidate, {
  maxDivergentTicks: 1_000,
});
const finished = performance.now();
const totalMilliseconds = finished - started;

if (comparison.summary.firstDivergenceTick !== 3) {
  throw new Error("Benchmark fixture no longer diverges at tick 3");
}
if (totalMilliseconds > 5_000) {
  throw new Error(
    `Benchmark exceeded the generous 5 second regression budget: ${totalMilliseconds.toFixed(2)} ms`,
  );
}

process.stdout.write(
  [
    "Benchmark passed (2 × 1,000-frame captures plus comparison).",
    `capture_ms=${(captured - started).toFixed(2)}`,
    `compare_ms=${(finished - captured).toFixed(2)}`,
    `total_ms=${totalMilliseconds.toFixed(2)}`,
    `rss_mb=${(process.memoryUsage().rss / 1024 / 1024).toFixed(2)}`,
    "",
  ].join("\n"),
);
