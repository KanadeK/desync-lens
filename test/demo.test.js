import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { runDemo } from "../src/demo.js";
import {
  makeTempDirectory,
  removeTempDirectory,
} from "./helpers.js";

test("runDemo writes deterministic replay, minimization, report, and manifest artifacts", async () => {
  const directory = await makeTempDirectory("demo-");
  try {
    const result = await runDemo(directory);
    assert.equal(result.comparison.summary.firstDivergenceTick, 3);
    assert.deepEqual(result.minimization.retainedTicks, [0, 3]);
    const manifest = JSON.parse(
      await readFile(join(directory, "manifest.json"), "utf8"),
    );
    assert.equal(manifest.firstDivergenceTick, 3);
    assert.equal(Object.keys(manifest.files).length, 6);
    assert.match(
      await readFile(join(directory, "index.html"), "utf8"),
      /Asteroid Patrol/,
    );
  } finally {
    await removeTempDirectory(directory);
  }
});
