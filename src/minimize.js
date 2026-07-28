import { cloneJson, jsonEqual } from "./canonical.js";
import { compareReplays } from "./compare.js";
import { DesyncLensError } from "./errors.js";
import { sha256 } from "./hash.js";
import {
  loadAdapter,
  neutralInputFor,
  readInputs,
  runAdapter,
} from "./adapter.js";

function splitIntoChunks(values, count) {
  const chunks = [];
  const chunkSize = Math.ceil(values.length / count);
  for (let index = 0; index < values.length; index += chunkSize) {
    chunks.push(values.slice(index, index + chunkSize));
  }
  return chunks;
}

function buildInputs(originalInputs, activeTicks, neutralInputs) {
  const active = new Set(activeTicks);
  return originalInputs.map((input, tick) =>
    active.has(tick) ? cloneJson(input) : cloneJson(neutralInputs[tick]),
  );
}

export async function minimizeInputs({
  baselineAdapter,
  candidateAdapter,
  inputs,
  seed = 1,
  config = {},
  createdAt = new Date().toISOString(),
}) {
  const neutralInputs = inputs.map((_, tick) =>
    neutralInputFor(baselineAdapter, tick),
  );
  const activeTicks = inputs
    .map((input, tick) => ({ input, tick }))
    .filter(({ input, tick }) => !jsonEqual(input, neutralInputs[tick]))
    .map(({ tick }) => tick);

  let attempts = 0;
  const evaluate = async (ticks) => {
    attempts += 1;
    const candidateInputs = buildInputs(inputs, ticks, neutralInputs);
    const [baselineReplay, candidateReplay] = await Promise.all([
      runAdapter({
        adapter: baselineAdapter,
        inputs: candidateInputs,
        seed,
        name: "minimized-baseline",
        createdAt,
        metadata: { minimizationAttempt: attempts },
      }),
      runAdapter({
        adapter: candidateAdapter,
        inputs: candidateInputs,
        seed,
        name: "minimized-candidate",
        createdAt,
        metadata: { minimizationAttempt: attempts },
      }),
    ]);
    const comparison = compareReplays(baselineReplay, candidateReplay, config);
    return {
      diverges: !comparison.match,
      inputs: candidateInputs,
      baselineReplay,
      candidateReplay,
      comparison,
    };
  };

  const originalEvaluation = await evaluate(activeTicks);
  if (!originalEvaluation.diverges) {
    throw new DesyncLensError(
      "The supplied adapters do not diverge for the supplied inputs and seed",
      {
        code: "NO_REPRODUCTION",
        details: { seed, activeTicks },
      },
    );
  }

  let retained = [...activeTicks];
  let granularity = 2;
  while (retained.length > 0) {
    const chunks = splitIntoChunks(retained, granularity);
    let reduced = false;
    for (const chunk of chunks) {
      const removed = new Set(chunk);
      const trial = retained.filter((tick) => !removed.has(tick));
      const evaluation = await evaluate(trial);
      if (evaluation.diverges) {
        retained = trial;
        granularity = Math.max(2, granularity - 1);
        reduced = true;
        break;
      }
    }
    if (reduced) {
      continue;
    }
    if (granularity >= retained.length) {
      break;
    }
    granularity = Math.min(retained.length, granularity * 2);
  }

  for (const tick of [...retained]) {
    const trial = retained.filter((candidateTick) => candidateTick !== tick);
    const evaluation = await evaluate(trial);
    if (evaluation.diverges) {
      retained = trial;
    }
  }

  const finalEvaluation = await evaluate(retained);
  return {
    format: "desync-lens/minimization@1",
    generatedAt: createdAt,
    seed,
    originalActiveTicks: activeTicks,
    retainedTicks: retained,
    removedTicks: activeTicks.filter((tick) => !retained.includes(tick)),
    attempts,
    oneMinimal: true,
    inputs: finalEvaluation.inputs,
    inputHash: sha256(finalEvaluation.inputs),
    baselineReplay: finalEvaluation.baselineReplay,
    candidateReplay: finalEvaluation.candidateReplay,
    comparison: finalEvaluation.comparison,
  };
}

export async function minimizeFromPaths({
  baselineAdapterPath,
  candidateAdapterPath,
  inputsPath,
  seed = 1,
  config = {},
  createdAt = new Date().toISOString(),
}) {
  const [baseline, candidate, inputData] = await Promise.all([
    loadAdapter(baselineAdapterPath),
    loadAdapter(candidateAdapterPath),
    readInputs(inputsPath),
  ]);
  return minimizeInputs({
    baselineAdapter: baseline.adapter,
    candidateAdapter: candidate.adapter,
    inputs: inputData.inputs,
    seed,
    config,
    createdAt,
  });
}
