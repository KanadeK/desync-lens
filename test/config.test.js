import assert from "node:assert/strict";
import { join } from "node:path";
import { writeFile } from "node:fs/promises";
import test from "node:test";

import {
  normalizeCompareConfig,
  readCompareConfig,
} from "../src/config.js";
import {
  makeTempDirectory,
  removeTempDirectory,
} from "./helpers.js";

test("normalizeCompareConfig applies defaults and validates bounds", () => {
  const config = normalizeCompareConfig({
    numericTolerance: { absolute: 0.1 },
  });
  assert.equal(config.numericTolerance.absolute, 0.1);
  assert.equal(config.numericTolerance.relative, 0);
  assert.deepEqual(config.ignore, []);
  assert.throws(
    () => normalizeCompareConfig({ ignore: "no" }),
    /config.ignore/,
  );
  assert.throws(
    () => normalizeCompareConfig({ numericTolerance: { absolute: -1 } }),
    /non-negative/,
  );
  assert.throws(
    () => normalizeCompareConfig({ maxDivergentTicks: 0 }),
    /positive integer/,
  );
});

test("readCompareConfig reads valid JSON and explains invalid files", async () => {
  const directory = await makeTempDirectory("config-");
  try {
    const valid = join(directory, "valid.json");
    const invalid = join(directory, "invalid.json");
    await writeFile(valid, '{"ignore":["/state/debug/**"]}', "utf8");
    await writeFile(invalid, "{", "utf8");
    assert.deepEqual((await readCompareConfig(valid)).ignore, ["/state/debug/**"]);
    await assert.rejects(() => readCompareConfig(invalid), /Cannot read config/);
    assert.equal((await readCompareConfig()).ignore.length, 0);
  } finally {
    await removeTempDirectory(directory);
  }
});
