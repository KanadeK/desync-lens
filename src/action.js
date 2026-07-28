import { appendFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { compareReplayFiles } from "./compare.js";
import { readCompareConfig } from "./config.js";
import { EXIT_CODES } from "./errors.js";
import { writeJson, writeText } from "./io.js";
import { generateHtmlReport } from "./report.js";

function input(name, fallback = "") {
  const uppercaseName = name.toUpperCase();
  const normalizedKey = `INPUT_${uppercaseName.replaceAll("-", "_")}`;
  const literalKey = `INPUT_${uppercaseName}`;
  // GitHub preserves hyphens in action input environment variable names.
  // Accept the underscore form too so direct Node integrations stay ergonomic.
  const value = process.env[literalKey] ?? process.env[normalizedKey];
  return value === undefined || value === "" ? fallback : value;
}

function commandEscape(value) {
  return String(value)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
}

async function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `${name}=${String(value)}\n`, "utf8");
  } else {
    process.stdout.write(`::set-output name=${name}::${commandEscape(value)}\n`);
  }
}

async function appendSummary(markdown) {
  if (!process.env.GITHUB_STEP_SUMMARY) {
    return;
  }
  await mkdir(dirname(process.env.GITHUB_STEP_SUMMARY), { recursive: true });
  await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown, "utf8");
}

function parseBoolean(value, fallback) {
  if (value === "") {
    return fallback;
  }
  return !["false", "0", "no"].includes(value.toLowerCase());
}

export async function runAction() {
  const baseline = input("baseline");
  const candidate = input("candidate");
  if (!baseline || !candidate) {
    throw new Error("baseline and candidate inputs are required");
  }
  const configPath = input("config");
  const reportPath = resolve(input("report", "desync-lens-report.html"));
  const jsonPath = input("json-report");
  const failOnDesync = parseBoolean(input("fail-on-desync", "true"), true);

  const comparison = await compareReplayFiles(
    baseline,
    candidate,
    await readCompareConfig(configPath || undefined),
  );
  await writeText(reportPath, generateHtmlReport(comparison));
  if (jsonPath) {
    await writeJson(jsonPath, comparison);
  }

  await Promise.all([
    setOutput("match", comparison.match),
    setOutput(
      "first-divergence-tick",
      comparison.summary.firstDivergenceTick ?? "",
    ),
    setOutput("difference-count", comparison.summary.differenceCount),
    setOutput("report", reportPath),
  ]);
  await appendSummary(
    [
      "## Desync Lens",
      "",
      `**Result:** ${comparison.match ? "SYNC" : "DESYNC"}`,
      `**First divergence:** ${comparison.summary.firstDivergenceTick ?? "none"}`,
      `**Visible differences:** ${comparison.summary.differenceCount}`,
      "",
      comparison.diagnosis.message,
      "",
      `HTML report: \`${reportPath}\``,
      "",
    ].join("\n"),
  );

  if (!comparison.match && failOnDesync) {
    process.stderr.write(
      `::error title=Desync detected::First divergent tick ${commandEscape(
        comparison.summary.firstDivergenceTick,
      )}\n`,
    );
    return EXIT_CODES.DESYNC;
  }
  return EXIT_CODES.OK;
}

const invokedDirectly =
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  try {
    process.exitCode = await runAction();
  } catch (error) {
    process.stderr.write(
      `::error title=Desync Lens failed::${commandEscape(error.message ?? error)}\n`,
    );
    process.exitCode = 1;
  }
}
