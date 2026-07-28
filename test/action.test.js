import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { runAction } from "../src/action.js";
import { runDemo } from "../src/demo.js";
import {
  makeTempDirectory,
  removeTempDirectory,
} from "./helpers.js";

const ACTION_ENV_KEYS = [
  "INPUT_BASELINE",
  "INPUT_CANDIDATE",
  "INPUT_CONFIG",
  "INPUT_REPORT",
  "INPUT_JSON_REPORT",
  "INPUT_FAIL_ON_DESYNC",
  "INPUT_FAIL-ON-DESYNC",
  "GITHUB_OUTPUT",
  "GITHUB_STEP_SUMMARY",
];

function saveEnvironment() {
  return Object.fromEntries(ACTION_ENV_KEYS.map((key) => [key, process.env[key]]));
}

function restoreEnvironment(snapshot) {
  for (const key of ACTION_ENV_KEYS) {
    if (snapshot[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = snapshot[key];
    }
  }
}

test("GitHub Action writes outputs, summary, JSON, and HTML reports", async () => {
  const directory = await makeTempDirectory("action-");
  const snapshot = saveEnvironment();
  try {
    await runDemo(directory);
    process.env.INPUT_BASELINE = join(directory, "baseline.replay.json");
    process.env.INPUT_CANDIDATE = join(directory, "candidate.replay.json");
    process.env.INPUT_REPORT = join(directory, "action-report.html");
    process.env.INPUT_JSON_REPORT = join(directory, "action-report.json");
    process.env["INPUT_FAIL-ON-DESYNC"] = "false";
    process.env.GITHUB_OUTPUT = join(directory, "github-output.txt");
    process.env.GITHUB_STEP_SUMMARY = join(directory, "summary.md");

    assert.equal(await runAction(), 0);
    assert.match(await readFile(process.env.GITHUB_OUTPUT, "utf8"), /match=false/);
    assert.match(
      await readFile(process.env.GITHUB_STEP_SUMMARY, "utf8"),
      /First divergence:\*\* 3/,
    );
    assert.equal(
      JSON.parse(await readFile(process.env.INPUT_JSON_REPORT, "utf8")).match,
      false,
    );

    delete process.env["INPUT_FAIL-ON-DESYNC"];
    process.env.INPUT_FAIL_ON_DESYNC = "true";
    assert.equal(await runAction(), 2);
  } finally {
    restoreEnvironment(snapshot);
    await removeTempDirectory(directory);
  }
});

test("GitHub Action rejects missing replay inputs", async () => {
  const snapshot = saveEnvironment();
  try {
    delete process.env.INPUT_BASELINE;
    delete process.env.INPUT_CANDIDATE;
    await assert.rejects(() => runAction(), /required/);
  } finally {
    restoreEnvironment(snapshot);
  }
});
