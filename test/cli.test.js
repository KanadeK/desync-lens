import assert from "node:assert/strict";
import { access, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import test from "node:test";

import { executeCli } from "../src/cli.js";
import {
  makeTempDirectory,
  removeTempDirectory,
  TextSink,
} from "./helpers.js";

const FIXTURE = resolve("examples", "asteroid-patrol");

async function run(argv) {
  const output = new TextSink();
  const errorOutput = new TextSink();
  const code = await executeCli(argv, { output, errorOutput });
  return { code, stdout: output.value, stderr: errorOutput.value };
}

test("CLI help, version, and usage failures have stable exits", async () => {
  assert.equal((await run(["--help"])).code, 0);
  assert.match((await run(["version"])).stdout, /^0\.1\.0/);
  const unknown = await run(["wat"]);
  assert.equal(unknown.code, 64);
  assert.match(unknown.stderr, /Unknown command/);
  assert.equal((await run(["compare"])).code, 64);
});

test("CLI captures, verifies, compares, and writes reports with real exits", async () => {
  const directory = await makeTempDirectory("cli-");
  try {
    const baseline = join(directory, "baseline.json");
    const candidate = join(directory, "candidate.json");
    const report = join(directory, "report.html");
    const comparisonJson = join(directory, "comparison.json");
    const shared = [
      "--inputs",
      join(FIXTURE, "inputs.json"),
      "--seed",
      "404",
    ];

    const baselineCapture = await run([
      "capture",
      "--adapter",
      join(FIXTURE, "reference.mjs"),
      ...shared,
      "--out",
      baseline,
    ]);
    const candidateCapture = await run([
      "capture",
      "--adapter",
      join(FIXTURE, "buggy.mjs"),
      ...shared,
      "--out",
      candidate,
    ]);
    assert.equal(baselineCapture.code, 0);
    assert.equal(candidateCapture.code, 0);
    assert.equal((await run(["verify", baseline])).code, 0);

    const comparison = await run([
      "compare",
      baseline,
      candidate,
      "--html",
      report,
      "--json",
      comparisonJson,
    ]);
    assert.equal(comparison.code, 2);
    assert.match(comparison.stdout, /DESYNC tick=3/);
    assert.equal(
      JSON.parse(await readFile(comparisonJson, "utf8")).summary
        .firstDivergenceTick,
      3,
    );
    await access(report);
    assert.equal(
      (
        await run([
          "compare",
          baseline,
          candidate,
          "--no-fail",
          "--quiet",
        ])
      ).code,
      0,
    );
    assert.equal((await run(["compare", baseline, baseline])).code, 0);

    const tampered = JSON.parse(await readFile(baseline, "utf8"));
    tampered.frames[0].state.score = 999;
    const tamperedPath = join(directory, "tampered.json");
    await writeFile(tamperedPath, JSON.stringify(tampered), "utf8");
    const invalid = await run(["verify", tamperedPath]);
    assert.equal(invalid.code, 3);
    assert.match(invalid.stderr, /INVALID/);
  } finally {
    await removeTempDirectory(directory);
  }
});

test("CLI minimize and demo produce complete artifacts", async () => {
  const directory = await makeTempDirectory("cli-extra-");
  try {
    const minimized = join(directory, "minimized.json");
    const report = join(directory, "minimal.html");
    const baselineReplay = join(directory, "minimal-baseline.json");
    const candidateReplay = join(directory, "minimal-candidate.json");
    const result = await run([
      "minimize",
      "--baseline-adapter",
      join(FIXTURE, "reference.mjs"),
      "--candidate-adapter",
      join(FIXTURE, "buggy.mjs"),
      "--inputs",
      join(FIXTURE, "inputs.json"),
      "--seed",
      "404",
      "--out",
      minimized,
      "--report",
      report,
      "--baseline-replay",
      baselineReplay,
      "--candidate-replay",
      candidateReplay,
    ]);
    assert.equal(result.code, 0);
    assert.deepEqual(
      JSON.parse(await readFile(minimized, "utf8")).retainedTicks,
      [0, 3],
    );
    await Promise.all([
      access(report),
      access(baselineReplay),
      access(candidateReplay),
    ]);

    const demoDirectory = join(directory, "demo");
    const demo = await run(["demo", "--out", demoDirectory]);
    assert.equal(demo.code, 0);
    assert.match(demo.stdout, /first_divergence_tick=3/);
    await access(join(demoDirectory, "index.html"));
  } finally {
    await removeTempDirectory(directory);
  }
});
