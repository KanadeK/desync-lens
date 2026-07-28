import assert from "node:assert/strict";
import test from "node:test";

import { ReplayRecorder, rehashReplay } from "../src/replay.js";
import { validateReplay } from "../src/schema.js";

function fixtureReplay() {
  const recorder = new ReplayRecorder({
    initialState: { score: 0 },
    name: "fixture",
    seed: 7,
    adapter: "test",
    createdAt: "2026-07-28T00:00:00.000Z",
  });
  recorder.record({
    tick: 0,
    input: { fire: true },
    state: { score: 10 },
    events: [{ type: "hit" }],
  });
  recorder.record({
    tick: 1,
    input: { fire: false },
    state: { score: 10 },
  });
  return recorder.finish();
}

test("ReplayRecorder builds a verifiable hash chain", () => {
  const replay = fixtureReplay();
  const validation = validateReplay(replay);
  assert.equal(validation.ok, true);
  assert.equal(validation.frameCount, 2);
  assert.equal(replay.frames[0].previousHash, replay.initial.hash);
  assert.equal(replay.finalHash, replay.frames[1].hash);
});

test("validation detects payload and chain tampering", () => {
  const replay = fixtureReplay();
  replay.frames[0].state.score = 999;
  const validation = validateReplay(replay);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((error) => error.code === "HASH"));
  assert.ok(validation.errors.some((error) => error.code === "HASH_CHAIN"));
});

test("rehashReplay intentionally creates a new valid chain", () => {
  const replay = fixtureReplay();
  replay.frames[0].state.score = 11;
  const rehashed = rehashReplay(replay);
  assert.equal(validateReplay(rehashed).ok, true);
  assert.notEqual(rehashed.finalHash, fixtureReplay().finalHash);
});

test("ReplayRecorder rejects missing state and non-contiguous ticks", () => {
  assert.throws(() => new ReplayRecorder({}), /initialState/);
  const recorder = new ReplayRecorder({
    initialState: {},
    createdAt: "2026-07-28T00:00:00.000Z",
  });
  assert.throws(
    () => recorder.record({ tick: 2, input: {}, state: {} }),
    /Expected tick 0/,
  );
});

test("validation reports structural replay problems", () => {
  const validation = validateReplay({
    format: "wrong",
    meta: {},
    initial: {},
    frames: [],
    finalHash: "",
  });
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((error) => error.code === "FORMAT"));
  assert.ok(validation.errors.some((error) => error.path === "/meta/name"));
});

test("validation returns structured errors for malformed frames without crashing", () => {
  assert.equal(validateReplay(null).ok, false);
  assert.equal(validateReplay({ frames: "no" }).ok, false);
  const replay = fixtureReplay();
  replay.frames[0] = null;
  replay.frames[1].tick = 9;
  delete replay.frames[1].input;
  replay.frames[1].events = "bad";
  replay.finalHash = "wrong";
  const validation = validateReplay(replay);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((error) => error.code === "TYPE"));
  assert.ok(validation.errors.some((error) => error.code === "TICK"));
  assert.ok(validation.errors.some((error) => error.code === "REQUIRED"));
  assert.ok(validation.errors.some((error) => error.code === "FINAL_HASH"));
});
