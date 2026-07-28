import assert from "node:assert/strict";
import { join } from "node:path";
import { writeFile } from "node:fs/promises";
import test from "node:test";

import {
  compareReplayFiles,
  compareReplays,
  readReplay,
} from "../src/compare.js";
import { ReplayRecorder, rehashReplay } from "../src/replay.js";
import {
  makeTempDirectory,
  removeTempDirectory,
} from "./helpers.js";

function makeReplay({
  initial = { value: 0 },
  input = { action: false },
  state = { value: 1 },
  events = [],
  frames = 1,
} = {}) {
  const recorder = new ReplayRecorder({
    initialState: initial,
    name: "compare-fixture",
    seed: 9,
    adapter: "fixture",
    createdAt: "2026-07-28T00:00:00.000Z",
  });
  for (let tick = 0; tick < frames; tick += 1) {
    recorder.record({ tick, input, state: { ...state, tick }, events });
  }
  return recorder.finish();
}

test("comparison diagnoses initial-state, input, simulation, event, and length faults", () => {
  const baseline = makeReplay();

  const initial = makeReplay({ initial: { value: 99 } });
  assert.equal(compareReplays(baseline, initial).diagnosis.category, "initial-state");

  const input = rehashReplay(structuredClone(baseline));
  input.frames[0].input.action = true;
  const inputRehashed = rehashReplay(input);
  assert.equal(compareReplays(baseline, inputRehashed).diagnosis.category, "input");

  const state = structuredClone(baseline);
  state.frames[0].state.value = 2;
  assert.equal(
    compareReplays(baseline, rehashReplay(state)).diagnosis.category,
    "simulation",
  );

  const events = structuredClone(baseline);
  events.frames[0].events.push({ type: "sound" });
  assert.equal(
    compareReplays(baseline, rehashReplay(events)).diagnosis.category,
    "events",
  );

  const longer = makeReplay({ frames: 2 });
  assert.equal(compareReplays(baseline, longer).diagnosis.category, "length");
});

test("comparison enforces timeline caps and rejects invalid replay evidence", () => {
  const baseline = makeReplay({ frames: 4 });
  const candidate = structuredClone(baseline);
  for (const frame of candidate.frames) {
    frame.state.value += 1;
  }
  const comparison = compareReplays(baseline, rehashReplay(candidate), {
    maxDivergentTicks: 2,
  });
  assert.equal(comparison.timeline.length, 2);
  assert.equal(comparison.summary.timelineTruncated, true);
  assert.throws(
    () => compareReplays({ nope: true }, baseline),
    /failed integrity validation/,
  );
});

test("readReplay and compareReplayFiles handle disk evidence", async () => {
  const directory = await makeTempDirectory("compare-");
  try {
    const baselinePath = join(directory, "a.json");
    const candidatePath = join(directory, "b.json");
    const invalidPath = join(directory, "invalid.json");
    const replay = makeReplay();
    await Promise.all([
      writeFile(baselinePath, JSON.stringify(replay), "utf8"),
      writeFile(candidatePath, JSON.stringify(replay), "utf8"),
      writeFile(invalidPath, "{", "utf8"),
    ]);
    assert.equal(
      (await compareReplayFiles(baselinePath, candidatePath)).match,
      true,
    );
    assert.equal((await readReplay(baselinePath)).format, "desync-lens/replay@1");
    await assert.rejects(() => readReplay(invalidPath), /Cannot read replay/);
  } finally {
    await removeTempDirectory(directory);
  }
});
