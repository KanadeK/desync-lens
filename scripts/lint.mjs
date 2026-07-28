import { readFile, readdir } from "node:fs/promises";
import { basename, extname, join, relative, resolve } from "node:path";

import { VERSION } from "../src/cli.js";
import { run } from "./process.mjs";

const ROOT = resolve(".");
const EXCLUDED_DIRECTORIES = new Set([
  ".git",
  ".tmp",
  "coverage",
  "dist-release",
  "node_modules",
]);
const TEXT_EXTENSIONS = new Set([
  ".cjs",
  ".css",
  ".d.ts",
  ".html",
  ".js",
  ".json",
  ".md",
  ".mjs",
  ".svg",
  ".txt",
  ".yml",
  ".yaml",
]);
const TEXT_BASENAMES = new Set([
  ".editorconfig",
  ".gitattributes",
  ".gitignore",
  "LICENSE",
]);

async function walk(directory, files = []) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory() && EXCLUDED_DIRECTORIES.has(entry.name)) {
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

function extension(path) {
  if (path.endsWith(".d.ts")) {
    return ".d.ts";
  }
  return extname(path).toLowerCase();
}

const files = await walk(ROOT);
const problems = [];
let checkedTextFiles = 0;
let checkedScripts = 0;
let checkedJsonFiles = 0;

for (const path of files) {
  const ext = extension(path);
  if (!TEXT_EXTENSIONS.has(ext) && !TEXT_BASENAMES.has(basename(path))) {
    continue;
  }
  const name = relative(ROOT, path).replaceAll("\\", "/");
  const content = await readFile(path, "utf8");
  checkedTextFiles += 1;
  if (!content.endsWith("\n")) {
    problems.push(`${name}: missing final newline`);
  }
  if (content.endsWith("\n\n")) {
    problems.push(`${name}: multiple blank lines at EOF`);
  }
  content.split(/\r?\n/).forEach((line, index) => {
    if (/[ \t]+$/.test(line)) {
      problems.push(`${name}:${index + 1}: trailing whitespace`);
    }
    if (line.includes("\t")) {
      problems.push(`${name}:${index + 1}: tab character`);
    }
  });
  if (ext === ".json") {
    checkedJsonFiles += 1;
    try {
      JSON.parse(content);
    } catch (error) {
      problems.push(`${name}: invalid JSON: ${error.message}`);
    }
  }
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") {
    checkedScripts += 1;
    const result = run(process.execPath, ["--check", path], {
      capture: true,
      allowFailure: true,
    });
    if (result.status !== 0) {
      problems.push(`${name}: syntax check failed\n${result.stderr}`);
    }
  }
}

const packageJson = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));
if (packageJson.version !== VERSION) {
  problems.push(
    `package.json version ${packageJson.version} does not match CLI version ${VERSION}`,
  );
}
const binary = await readFile(join(ROOT, "bin", "desync-lens.js"), "utf8");
if (!binary.startsWith("#!/usr/bin/env node\n")) {
  problems.push("bin/desync-lens.js must start with a portable Node shebang");
}

if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(
    `Lint passed: ${checkedTextFiles} text files, ${checkedScripts} scripts, ${checkedJsonFiles} JSON files.\n`,
  );
}
