import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { loadAdapter, readInputs, runAdapter } from "./adapter.js";
import { compareReplays } from "./compare.js";
import { minimizeInputs } from "./minimize.js";
import { generateHtmlReport } from "./report.js";
import { sha256 } from "./hash.js";

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FIXED_DEMO_TIME = "2026-07-28T00:00:00.000Z";

async function writeJson(path, value) {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function runDemo(outputDirectory = join(PACKAGE_ROOT, "examples", "generated")) {
  const target = resolve(outputDirectory);
  await mkdir(target, { recursive: true });

  const fixtureRoot = join(PACKAGE_ROOT, "examples", "asteroid-patrol");
  const [baselineModule, candidateModule, inputData] = await Promise.all([
    loadAdapter(join(fixtureRoot, "reference.mjs")),
    loadAdapter(join(fixtureRoot, "buggy.mjs")),
    readInputs(join(fixtureRoot, "inputs.json")),
  ]);

  const common = {
    inputs: inputData.inputs,
    seed: 404,
    createdAt: FIXED_DEMO_TIME,
    metadata: inputData.metadata,
  };
  const [baselineReplay, candidateReplay] = await Promise.all([
    runAdapter({
      adapter: baselineModule.adapter,
      name: "Asteroid Patrol · reference",
      ...common,
    }),
    runAdapter({
      adapter: candidateModule.adapter,
      name: "Asteroid Patrol · cooldown candidate",
      ...common,
    }),
  ]);
  const comparison = compareReplays(baselineReplay, candidateReplay);
  comparison.generatedAt = FIXED_DEMO_TIME;
  const minimization = await minimizeInputs({
    baselineAdapter: baselineModule.adapter,
    candidateAdapter: candidateModule.adapter,
    inputs: inputData.inputs,
    seed: 404,
    createdAt: FIXED_DEMO_TIME,
  });
  const html = generateHtmlReport(comparison, {
    title: "Desync Lens Demo · Asteroid Patrol",
    sourceLabel: "Deterministic fixture · seed 404",
  });

  const paths = {
    baseline: join(target, "baseline.replay.json"),
    candidate: join(target, "candidate.replay.json"),
    comparison: join(target, "comparison.json"),
    minimized: join(target, "minimized-inputs.json"),
    report: join(target, "report.html"),
    index: join(target, "index.html"),
    manifest: join(target, "manifest.json"),
  };
  await Promise.all([
    writeJson(paths.baseline, baselineReplay),
    writeJson(paths.candidate, candidateReplay),
    writeJson(paths.comparison, comparison),
    writeJson(paths.minimized, {
      format: minimization.format,
      seed: minimization.seed,
      originalActiveTicks: minimization.originalActiveTicks,
      retainedTicks: minimization.retainedTicks,
      removedTicks: minimization.removedTicks,
      attempts: minimization.attempts,
      oneMinimal: minimization.oneMinimal,
      inputs: minimization.inputs,
      firstDivergenceTick:
        minimization.comparison.summary.firstDivergenceTick,
    }),
    writeFile(paths.report, html, "utf8"),
    writeFile(paths.index, html, "utf8"),
  ]);

  const manifest = {
    format: "desync-lens/demo-manifest@1",
    generatedAt: FIXED_DEMO_TIME,
    seed: 404,
    firstDivergenceTick: comparison.summary.firstDivergenceTick,
    retainedTicks: minimization.retainedTicks,
    files: {},
  };
  for (const [name, path] of Object.entries(paths)) {
    if (name === "manifest") {
      continue;
    }
    const content = await import("node:fs/promises").then(({ readFile }) =>
      readFile(path),
    );
    manifest.files[name] = {
      file: path.split(/[\\/]/).at(-1),
      sha256: sha256(content),
    };
  }
  await writeJson(paths.manifest, manifest);

  return {
    outputDirectory: target,
    paths,
    comparison,
    minimization: {
      retainedTicks: minimization.retainedTicks,
      removedTicks: minimization.removedTicks,
      attempts: minimization.attempts,
    },
  };
}
