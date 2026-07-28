import { resolve } from "node:path";

import { captureFromPaths } from "./adapter.js";
import { compareReplayFiles, readReplay } from "./compare.js";
import { readCompareConfig } from "./config.js";
import { runDemo } from "./demo.js";
import {
  DesyncLensError,
  EXIT_CODES,
} from "./errors.js";
import { writeJson, writeText } from "./io.js";
import { minimizeFromPaths } from "./minimize.js";
import { generateHtmlReport } from "./report.js";
import { validateReplay } from "./schema.js";

export const VERSION = "0.1.0";

const HELP = `Desync Lens ${VERSION}
Engine-agnostic deterministic replay forensics for games.

Usage:
  desync-lens capture --adapter FILE --inputs FILE --out FILE [--seed VALUE]
  desync-lens compare BASELINE CANDIDATE [--config FILE] [--html FILE] [--json FILE]
  desync-lens verify REPLAY
  desync-lens minimize --baseline-adapter FILE --candidate-adapter FILE
                       --inputs FILE --out FILE [--seed VALUE] [--report FILE]
  desync-lens demo [--out DIRECTORY]

Commands:
  capture   Run a game adapter and write a hash-chained replay.
  compare   Locate the first divergent tick and changed JSON paths.
  verify    Validate replay shape and every link in its SHA-256 hash chain.
  minimize  Neutralize irrelevant input ticks until a 1-minimal repro remains.
  demo      Generate the bundled Asteroid Patrol evidence set and HTML report.

Compare exit codes:
  0  synchronized
  2  desynchronized
  3  invalid or tampered replay
  64 invalid command usage

Examples:
  desync-lens demo --out ./desync-demo
  desync-lens compare ./before.replay.json ./after.replay.json --html report.html
`;

function parseArguments(tokens) {
  const options = {};
  const positionals = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === "--") {
      positionals.push(...tokens.slice(index + 1));
      break;
    }
    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }
    const equalsIndex = token.indexOf("=");
    if (equalsIndex !== -1) {
      options[token.slice(2, equalsIndex)] = token.slice(equalsIndex + 1);
      continue;
    }
    const key = token.slice(2);
    const next = tokens[index + 1];
    if (next !== undefined && !next.startsWith("--")) {
      options[key] = next;
      index += 1;
    } else {
      options[key] = true;
    }
  }
  return { options, positionals };
}

function required(options, key) {
  const value = options[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new DesyncLensError(`Missing required option --${key}`, {
      code: "USAGE",
    });
  }
  return value;
}

function parseSeed(value) {
  if (value === undefined) {
    return 1;
  }
  if (typeof value !== "string") {
    throw new DesyncLensError("--seed requires a value", { code: "USAGE" });
  }
  if (/^-?\d+$/.test(value)) {
    const numeric = Number(value);
    if (Number.isSafeInteger(numeric)) {
      return numeric;
    }
  }
  return value;
}

function booleanOption(value, defaultValue) {
  if (value === undefined) {
    return defaultValue;
  }
  if (value === true || value === "true" || value === "1") {
    return true;
  }
  if (value === "false" || value === "0") {
    return false;
  }
  throw new DesyncLensError(`Invalid boolean option value ${String(value)}`, {
    code: "USAGE",
  });
}

function errorExitCode(error) {
  if (error.code === "USAGE") {
    return EXIT_CODES.USAGE;
  }
  if (error.code === "INVALID_REPLAY") {
    return EXIT_CODES.INVALID_REPLAY;
  }
  return EXIT_CODES.INTERNAL;
}

function printSummary(comparison, output) {
  if (comparison.match) {
    output.write(
      `SYNC ${comparison.baseline.frameCount} frames · ${comparison.baseline.finalHash}\n`,
    );
    return;
  }
  output.write(
    [
      `DESYNC tick=${comparison.summary.firstDivergenceTick}`,
      `visible_diffs=${comparison.summary.differenceCount}`,
      `category=${comparison.diagnosis.category}`,
      comparison.diagnosis.message,
      "",
    ].join("\n"),
  );
}

async function commandCapture(options, output) {
  const replay = await captureFromPaths({
    adapterPath: required(options, "adapter"),
    inputsPath: required(options, "inputs"),
    seed: parseSeed(options.seed),
    name: typeof options.name === "string" ? options.name : undefined,
  });
  const destination = await writeJson(required(options, "out"), replay);
  output.write(
    `CAPTURED frames=${replay.frames.length} final_hash=${replay.finalHash}\n${destination}\n`,
  );
  return EXIT_CODES.OK;
}

async function commandCompare(options, positionals, output) {
  const baselinePath =
    typeof options.baseline === "string" ? options.baseline : positionals[0];
  const candidatePath =
    typeof options.candidate === "string" ? options.candidate : positionals[1];
  if (!baselinePath || !candidatePath) {
    throw new DesyncLensError(
      "compare requires BASELINE and CANDIDATE replay paths",
      { code: "USAGE" },
    );
  }
  const config = await readCompareConfig(
    typeof options.config === "string" ? options.config : undefined,
  );
  const comparison = await compareReplayFiles(
    baselinePath,
    candidatePath,
    config,
  );

  if (typeof options.html === "string") {
    await writeText(options.html, generateHtmlReport(comparison));
  }
  if (typeof options.json === "string") {
    await writeJson(options.json, comparison);
  }
  if (options.json === true) {
    output.write(`${JSON.stringify(comparison, null, 2)}\n`);
  } else if (!booleanOption(options.quiet, false)) {
    printSummary(comparison, output);
  }

  if (comparison.match || booleanOption(options["no-fail"], false)) {
    return EXIT_CODES.OK;
  }
  return EXIT_CODES.DESYNC;
}

async function commandVerify(options, positionals, output, errorOutput) {
  const path =
    typeof options.replay === "string" ? options.replay : positionals[0];
  if (!path) {
    throw new DesyncLensError("verify requires a replay path", {
      code: "USAGE",
    });
  }
  const replay = await readReplay(path);
  const validation = validateReplay(replay);
  if (!validation.ok) {
    errorOutput.write(`INVALID ${resolve(path)}\n`);
    for (const error of validation.errors) {
      errorOutput.write(`- ${error.code} ${error.path}: ${error.message}\n`);
    }
    return EXIT_CODES.INVALID_REPLAY;
  }
  output.write(
    `VALID frames=${validation.frameCount} final_hash=${validation.finalHash}\n`,
  );
  return EXIT_CODES.OK;
}

async function commandMinimize(options, output) {
  const result = await minimizeFromPaths({
    baselineAdapterPath: required(options, "baseline-adapter"),
    candidateAdapterPath: required(options, "candidate-adapter"),
    inputsPath: required(options, "inputs"),
    seed: parseSeed(options.seed),
    config: await readCompareConfig(
      typeof options.config === "string" ? options.config : undefined,
    ),
  });

  const minimizedDocument = {
    format: result.format,
    generatedAt: result.generatedAt,
    seed: result.seed,
    originalActiveTicks: result.originalActiveTicks,
    retainedTicks: result.retainedTicks,
    removedTicks: result.removedTicks,
    attempts: result.attempts,
    oneMinimal: result.oneMinimal,
    firstDivergenceTick: result.comparison.summary.firstDivergenceTick,
    inputs: result.inputs,
  };
  const destination = await writeJson(required(options, "out"), minimizedDocument);

  if (typeof options.report === "string") {
    await writeText(
      options.report,
      generateHtmlReport(result.comparison, {
        title: "Desync Lens · Minimized Reproducer",
        sourceLabel: `1-minimal input · ${result.attempts} replay attempts`,
      }),
    );
  }
  if (typeof options["baseline-replay"] === "string") {
    await writeJson(options["baseline-replay"], result.baselineReplay);
  }
  if (typeof options["candidate-replay"] === "string") {
    await writeJson(options["candidate-replay"], result.candidateReplay);
  }
  output.write(
    [
      `MINIMIZED active=${result.originalActiveTicks.length} retained=${result.retainedTicks.length}`,
      `ticks=${result.retainedTicks.join(",") || "none"}`,
      `attempts=${result.attempts}`,
      destination,
      "",
    ].join("\n"),
  );
  return EXIT_CODES.OK;
}

async function commandDemo(options, output) {
  const result = await runDemo(
    typeof options.out === "string" ? options.out : undefined,
  );
  output.write(
    [
      `DEMO first_divergence_tick=${result.comparison.summary.firstDivergenceTick}`,
      `minimal_ticks=${result.minimization.retainedTicks.join(",")}`,
      `attempts=${result.minimization.attempts}`,
      result.outputDirectory,
      "",
    ].join("\n"),
  );
  return EXIT_CODES.OK;
}

export async function executeCli(
  argv,
  {
    output = process.stdout,
    errorOutput = process.stderr,
  } = {},
) {
  const [command, ...tokens] = argv;
  if (!command || command === "help" || command === "--help" || command === "-h") {
    output.write(HELP);
    return EXIT_CODES.OK;
  }
  if (command === "--version" || command === "version") {
    output.write(`${VERSION}\n`);
    return EXIT_CODES.OK;
  }

  const { options, positionals } = parseArguments(tokens);
  if (options.help === true) {
    output.write(HELP);
    return EXIT_CODES.OK;
  }

  try {
    switch (command) {
      case "capture":
        return await commandCapture(options, output);
      case "compare":
        return await commandCompare(options, positionals, output);
      case "verify":
        return await commandVerify(options, positionals, output, errorOutput);
      case "minimize":
        return await commandMinimize(options, output);
      case "demo":
        return await commandDemo(options, output);
      default:
        throw new DesyncLensError(`Unknown command: ${command}`, {
          code: "USAGE",
        });
    }
  } catch (error) {
    const normalized =
      error instanceof DesyncLensError
        ? error
        : new DesyncLensError(error.message ?? String(error), {
            code: "INTERNAL",
          });
    errorOutput.write(`desync-lens: ${normalized.message}\n`);
    if (normalized.details?.errors) {
      for (const detail of normalized.details.errors) {
        errorOutput.write(`- ${detail.code} ${detail.path}: ${detail.message}\n`);
      }
    }
    if (normalized.code === "USAGE") {
      errorOutput.write("Run desync-lens --help for usage.\n");
    }
    return errorExitCode(normalized);
  }
}
