import assert from "node:assert/strict";
import test from "node:test";

import { compareReplays } from "../src/compare.js";
import { generateHtmlReport } from "../src/report.js";
import { ReplayRecorder } from "../src/replay.js";

function replay(score) {
  const recorder = new ReplayRecorder({
    initialState: { score: 0 },
    name: `<script>${score}`,
    seed: 1,
    adapter: "test",
    createdAt: "2026-07-28T00:00:00.000Z",
  });
  recorder.record({
    tick: 0,
    input: {},
    state: { score },
    events: [],
  });
  return recorder.finish();
}

test("HTML report is self-contained, filterable, and escapes replay data", () => {
  const comparison = compareReplays(replay(1), replay(2));
  const html = generateHtmlReport(comparison);
  assert.match(html, /<!doctype html>/);
  assert.match(html, /data-diff-row/);
  assert.match(html, /First divergence/);
  assert.match(html, /\/state\/score/);
  assert.doesNotMatch(html, /<script>1<\/script>/);
  assert.match(html, /&lt;script&gt;1/);
  assert.doesNotMatch(html, /https?:\/\/[^"]+\.(css|js)/);
});

test("matching report renders the synchronized state", () => {
  const value = replay(1);
  const html = generateHtmlReport(compareReplays(value, value));
  assert.match(html, /The simulations agree/);
  assert.match(html, />SYNC</);
  assert.match(html, /No differences/);
});
