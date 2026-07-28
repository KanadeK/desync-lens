import { runDemo } from "../src/demo.js";

function outputDirectory(argv) {
  const index = argv.indexOf("--out");
  if (index === -1) {
    return undefined;
  }
  if (!argv[index + 1]) {
    throw new Error("--out requires a directory");
  }
  return argv[index + 1];
}

const result = await runDemo(outputDirectory(process.argv.slice(2)));
process.stdout.write(
  [
    "Desync Lens demo generated.",
    `First divergence tick: ${result.comparison.summary.firstDivergenceTick}`,
    `1-minimal active ticks: ${result.minimization.retainedTicks.join(", ")}`,
    `Output: ${result.outputDirectory}`,
    "",
  ].join("\n"),
);
