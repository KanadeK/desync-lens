import { npm } from "./process.mjs";

const steps = [
  ["lint"],
  ["coverage"],
  ["demo"],
  ["benchmark"],
  ["secret-scan"],
];

for (const [script] of steps) {
  process.stdout.write(`\n==> npm run ${script}\n`);
  npm(["run", script]);
}

process.stdout.write("\n==> npm pack --dry-run\n");
npm(["pack", "--dry-run"]);
process.stdout.write("\nAll verification gates passed.\n");
