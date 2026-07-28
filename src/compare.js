import { readFile } from "node:fs/promises";

import { normalizeCompareConfig } from "./config.js";
import { diffValues } from "./diff.js";
import { DesyncLensError } from "./errors.js";
import { validateReplay } from "./schema.js";

function assertValidReplay(replay, label) {
  const validation = validateReplay(replay);
  if (!validation.ok) {
    throw new DesyncLensError(`${label} replay failed integrity validation`, {
      code: "INVALID_REPLAY",
      details: {
        label,
        errors: validation.errors,
      },
    });
  }
}

function scopeDiff(expected, actual, basePath, config) {
  const result = diffValues(expected, actual, {
    basePath,
    config,
    maxDiffs: config.maxDiffsPerScope,
  });
  return {
    count: result.differences.length,
    truncated: result.truncated,
    differences: result.differences,
  };
}

function missingFrameDifference(expected, actual) {
  if (expected === undefined) {
    return {
      count: 1,
      truncated: false,
      differences: [
        {
          path: "/frame",
          kind: "added",
          actual: { tick: actual.tick, hash: actual.hash },
        },
      ],
    };
  }
  return {
    count: 1,
    truncated: false,
    differences: [
      {
        path: "/frame",
        kind: "removed",
        expected: { tick: expected.tick, hash: expected.hash },
      },
    ],
  };
}

function diagnoseFirstDivergence(entry) {
  if (entry.frame.count > 0) {
    return {
      category: "length",
      message:
        "One replay ended before the other. Check early exits, dropped frames, or tick scheduling.",
    };
  }
  if (entry.input.count > 0) {
    return {
      category: "input",
      message:
        "The input streams differ at the first failing tick. Check capture ordering, device normalization, or network delivery.",
    };
  }
  if (entry.state.count > 0 && entry.events.count === 0) {
    return {
      category: "simulation",
      message:
        "Identical input produced different state. Inspect the first changed paths for order-of-operations, RNG, floating-point, or stale-state bugs.",
    };
  }
  if (entry.events.count > 0 && entry.state.count === 0) {
    return {
      category: "events",
      message:
        "State still matches but emitted events differ. Check event ordering, duplicate delivery, and side-effect timing.",
    };
  }
  return {
    category: "mixed",
    message:
      "State and emitted events diverged together. Start with the shallowest changed state path at this tick.",
  };
}

function makeTimelineEntry(tick, baselineFrame, candidateFrame, config) {
  const frame =
    baselineFrame === undefined || candidateFrame === undefined
      ? missingFrameDifference(baselineFrame, candidateFrame)
      : { count: 0, truncated: false, differences: [] };
  const input =
    baselineFrame === undefined || candidateFrame === undefined
      ? { count: 0, truncated: false, differences: [] }
      : scopeDiff(baselineFrame.input, candidateFrame.input, "/input", config);
  const state =
    baselineFrame === undefined || candidateFrame === undefined
      ? { count: 0, truncated: false, differences: [] }
      : scopeDiff(baselineFrame.state, candidateFrame.state, "/state", config);
  const events =
    baselineFrame === undefined || candidateFrame === undefined
      ? { count: 0, truncated: false, differences: [] }
      : scopeDiff(baselineFrame.events, candidateFrame.events, "/events", config);

  return {
    tick,
    baselineHash: baselineFrame?.hash ?? null,
    candidateHash: candidateFrame?.hash ?? null,
    frame,
    input,
    state,
    events,
    differenceCount: frame.count + input.count + state.count + events.count,
    truncated: frame.truncated || input.truncated || state.truncated || events.truncated,
  };
}

export function compareReplays(baseline, candidate, rawConfig = {}) {
  assertValidReplay(baseline, "baseline");
  assertValidReplay(candidate, "candidate");
  const config = normalizeCompareConfig(rawConfig);

  const initialState = scopeDiff(
    baseline.initial.state,
    candidate.initial.state,
    "/state",
    config,
  );
  const timeline = [];
  let totalDifferenceCount = initialState.count;
  let timelineTruncated = false;

  if (initialState.count > 0) {
    timeline.push({
      tick: -1,
      baselineHash: baseline.initial.hash,
      candidateHash: candidate.initial.hash,
      frame: { count: 0, truncated: false, differences: [] },
      input: { count: 0, truncated: false, differences: [] },
      state: initialState,
      events: { count: 0, truncated: false, differences: [] },
      differenceCount: initialState.count,
      truncated: initialState.truncated,
    });
  }

  const frameCount = Math.max(baseline.frames.length, candidate.frames.length);
  for (let tick = 0; tick < frameCount; tick += 1) {
    const entry = makeTimelineEntry(
      tick,
      baseline.frames[tick],
      candidate.frames[tick],
      config,
    );
    if (entry.differenceCount === 0) {
      continue;
    }
    totalDifferenceCount += entry.differenceCount;
    if (timeline.length < config.maxDivergentTicks) {
      timeline.push(entry);
    } else {
      timelineTruncated = true;
    }
  }

  const firstDivergence = timeline[0] ?? null;
  const match = firstDivergence === null;
  const diagnosis = match
    ? {
        category: "match",
        message: "All compared inputs, states, and events match under the active config.",
      }
    : firstDivergence.tick === -1
      ? {
          category: "initial-state",
          message:
            "The simulations start from different state. Compare seed handling, save loading, and initialization order.",
        }
      : diagnoseFirstDivergence(firstDivergence);

  return {
    format: "desync-lens/comparison@1",
    generatedAt: new Date().toISOString(),
    match,
    baseline: {
      name: baseline.meta.name,
      adapter: baseline.meta.adapter,
      seed: baseline.meta.seed,
      frameCount: baseline.frames.length,
      finalHash: baseline.finalHash,
    },
    candidate: {
      name: candidate.meta.name,
      adapter: candidate.meta.adapter,
      seed: candidate.meta.seed,
      frameCount: candidate.frames.length,
      finalHash: candidate.finalHash,
    },
    config,
    summary: {
      firstDivergenceTick: firstDivergence?.tick ?? null,
      divergentTicks: timeline.length,
      differenceCount: totalDifferenceCount,
      timelineTruncated,
      anyScopeTruncated: timeline.some((entry) => entry.truncated),
    },
    diagnosis,
    firstDivergence,
    timeline,
  };
}

export async function readReplay(path) {
  let parsed;
  try {
    parsed = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new DesyncLensError(`Cannot read replay ${path}: ${error.message}`, {
      code: "INVALID_REPLAY",
      details: { path },
    });
  }
  return parsed;
}

export async function compareReplayFiles(
  baselinePath,
  candidatePath,
  config = {},
) {
  const [baseline, candidate] = await Promise.all([
    readReplay(baselinePath),
    readReplay(candidatePath),
  ]);
  return compareReplays(baseline, candidate, config);
}
