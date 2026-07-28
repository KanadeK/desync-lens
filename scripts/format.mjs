import { readFile, readdir, writeFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";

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
  for (const entry of await readdir(directory, { withFileTypes: true })) {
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

let changed = 0;
for (const path of await walk(ROOT)) {
  const extension = path.endsWith(".d.ts") ? ".js" : extname(path).toLowerCase();
  if (!TEXT_EXTENSIONS.has(extension) && !TEXT_BASENAMES.has(basename(path))) {
    continue;
  }
  const original = await readFile(path, "utf8");
  const formatted = `${original
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n+$/g, "")}\n`;
  if (formatted !== original) {
    await writeFile(path, formatted, "utf8");
    changed += 1;
  }
}

process.stdout.write(`Formatted ${changed} file${changed === 1 ? "" : "s"}.\n`);
