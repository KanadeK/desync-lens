import assert from "node:assert/strict";
import test from "node:test";

import {
  diffValues,
  pointerPatternMatches,
} from "../src/diff.js";

test("JSON pointer patterns support one-level and recursive wildcards", () => {
  assert.equal(pointerPatternMatches("/state/*/x", "/state/player/x"), true);
  assert.equal(pointerPatternMatches("/state/**", "/state/player/body/x"), true);
  assert.equal(pointerPatternMatches("/state/*/x", "/state/player/body/x"), false);
  assert.equal(pointerPatternMatches("/", "/"), true);
});

test("diffValues emits added, removed, changed, and type differences", () => {
  const result = diffValues(
    { score: 1, mode: "play", removed: true, list: [1] },
    { score: 2, mode: 3, added: true, list: [1, 2] },
    { basePath: "/state" },
  );
  const byPath = new Map(result.differences.map((item) => [item.path, item]));
  assert.equal(byPath.get("/state/score").kind, "changed");
  assert.equal(byPath.get("/state/mode").kind, "type");
  assert.equal(byPath.get("/state/removed").kind, "removed");
  assert.equal(byPath.get("/state/added").kind, "added");
  assert.equal(byPath.get("/state/list/1").kind, "added");
});

test("diffValues honors ignores, tolerances, escaped pointers, and caps", () => {
  const result = diffValues(
    { "a/b": 1, ignored: { x: 1 }, values: [1, 2, 3] },
    { "a/b": 1.005, ignored: { x: 9 }, values: [4, 5, 6] },
    {
      basePath: "/state",
      config: {
        ignore: ["/state/ignored/**"],
        tolerances: [
          { path: "/state/a~1b", absolute: 0.01, relative: 0 },
        ],
      },
      maxDiffs: 2,
    },
  );
  assert.equal(result.differences.length, 2);
  assert.equal(result.truncated, true);
  assert.ok(result.differences.every((item) => item.path.startsWith("/state/values")));
});
