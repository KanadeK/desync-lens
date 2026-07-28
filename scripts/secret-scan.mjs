import { readFile, readdir } from "node:fs/promises";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(".");
const EXCLUDED = new Set([
  ".git",
  ".tmp",
  "coverage",
  "dist-release",
  "node_modules",
]);
const PATTERNS = [
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ["OpenAI key", /\bsk-[A-Za-z0-9_-]{32,}\b/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Slack token", /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
];

async function walk(directory, files = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && EXCLUDED.has(entry.name)) {
      continue;
    }
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await walk(path, files);
    } else {
      files.push(path);
    }
  }
  return files;
}

const findings = [];
let scanned = 0;
for (const path of await walk(ROOT)) {
  const buffer = await readFile(path);
  if (buffer.includes(0) || buffer.length > 5_000_000) {
    continue;
  }
  scanned += 1;
  const content = buffer.toString("utf8");
  for (const [label, pattern] of PATTERNS) {
    const match = pattern.exec(content);
    if (match) {
      const line = content.slice(0, match.index).split(/\r?\n/).length;
      findings.push(
        `${relative(ROOT, path).replaceAll("\\", "/")}:${line}: possible ${label}`,
      );
    }
  }
}

if (findings.length > 0) {
  process.stderr.write(`${findings.join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Secret scan passed: ${scanned} text files checked.\n`);
}
