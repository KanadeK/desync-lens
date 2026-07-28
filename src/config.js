import { readFile } from "node:fs/promises";

import { cloneJson } from "./canonical.js";
import { DesyncLensError } from "./errors.js";

export const DEFAULT_COMPARE_CONFIG = Object.freeze({
  ignore: [],
  numericTolerance: {
    absolute: 0,
    relative: 0,
  },
  tolerances: [],
  maxDiffsPerScope: 100,
  maxDivergentTicks: 100,
});

function nonNegativeNumber(value, path) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new DesyncLensError(`${path} must be a non-negative finite number`, {
      code: "INVALID_CONFIG",
      details: { path, value },
    });
  }
  return value;
}

export function normalizeCompareConfig(config = {}) {
  const merged = {
    ...cloneJson(DEFAULT_COMPARE_CONFIG),
    ...cloneJson(config),
    numericTolerance: {
      ...DEFAULT_COMPARE_CONFIG.numericTolerance,
      ...(config.numericTolerance ?? {}),
    },
  };

  if (!Array.isArray(merged.ignore) || !merged.ignore.every((item) => typeof item === "string")) {
    throw new DesyncLensError("config.ignore must be an array of JSON pointer patterns", {
      code: "INVALID_CONFIG",
    });
  }
  if (!Array.isArray(merged.tolerances)) {
    throw new DesyncLensError("config.tolerances must be an array", {
      code: "INVALID_CONFIG",
    });
  }

  merged.numericTolerance.absolute = nonNegativeNumber(
    merged.numericTolerance.absolute,
    "numericTolerance.absolute",
  );
  merged.numericTolerance.relative = nonNegativeNumber(
    merged.numericTolerance.relative,
    "numericTolerance.relative",
  );
  merged.tolerances = merged.tolerances.map((entry, index) => {
    if (!entry || typeof entry.path !== "string") {
      throw new DesyncLensError(`tolerances[${index}].path must be a string`, {
        code: "INVALID_CONFIG",
      });
    }
    return {
      path: entry.path,
      absolute: nonNegativeNumber(
        entry.absolute ?? merged.numericTolerance.absolute,
        `tolerances[${index}].absolute`,
      ),
      relative: nonNegativeNumber(
        entry.relative ?? merged.numericTolerance.relative,
        `tolerances[${index}].relative`,
      ),
    };
  });

  for (const key of ["maxDiffsPerScope", "maxDivergentTicks"]) {
    if (!Number.isInteger(merged[key]) || merged[key] < 1) {
      throw new DesyncLensError(`${key} must be a positive integer`, {
        code: "INVALID_CONFIG",
      });
    }
  }
  return merged;
}

export async function readCompareConfig(path) {
  if (!path) {
    return normalizeCompareConfig();
  }
  let parsed;
  try {
    parsed = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new DesyncLensError(`Cannot read config ${path}: ${error.message}`, {
      code: "INVALID_CONFIG",
    });
  }
  return normalizeCompareConfig(parsed);
}
