import { createHash } from "node:crypto";
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { basename, join, resolve } from "node:path";

import { runDemo } from "../src/demo.js";
import { npm } from "./process.mjs";

const ROOT = resolve(".");
const RELEASE_DIRECTORY = join(ROOT, "dist-release");
if (basename(RELEASE_DIRECTORY) !== "dist-release" || !RELEASE_DIRECTORY.startsWith(ROOT)) {
  throw new Error("Refusing to package into an unexpected directory");
}
await rm(RELEASE_DIRECTORY, { recursive: true, force: true });
await mkdir(RELEASE_DIRECTORY, { recursive: true });

const demo = await runDemo(join(ROOT, "examples", "generated"));
const packageJson = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));
npm(["pack", "--pack-destination", RELEASE_DIRECTORY]);

const demoAssets = [
  ["report.html", `desync-lens-demo-${packageJson.version}.html`],
  ["baseline.replay.json", "baseline.replay.json"],
  ["candidate.replay.json", "candidate.replay.json"],
  ["minimized-inputs.json", "minimized-inputs.json"],
  ["comparison.json", "comparison.json"],
  ["manifest.json", "demo-manifest.json"],
];
for (const [source, destination] of demoAssets) {
  await copyFile(
    join(demo.outputDirectory, source),
    join(RELEASE_DIRECTORY, destination),
  );
}

const files = (await readdir(RELEASE_DIRECTORY)).sort();
const manifest = {
  format: "desync-lens/release-manifest@1",
  version: packageJson.version,
  files: [],
};
for (const name of files) {
  const path = join(RELEASE_DIRECTORY, name);
  const data = await readFile(path);
  const details = await stat(path);
  manifest.files.push({
    name,
    bytes: details.size,
    sha256: createHash("sha256").update(data).digest("hex"),
  });
}
await writeFile(
  join(RELEASE_DIRECTORY, "release-manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
  "utf8",
);

const manifestData = await readFile(
  join(RELEASE_DIRECTORY, "release-manifest.json"),
);
manifest.files.push({
  name: "release-manifest.json",
  bytes: manifestData.length,
  sha256: createHash("sha256").update(manifestData).digest("hex"),
});
const checksumLines = manifest.files
  .sort((left, right) => left.name.localeCompare(right.name))
  .map((entry) => `${entry.sha256}  ${entry.name}`);
await writeFile(
  join(RELEASE_DIRECTORY, "SHA256SUMS.txt"),
  `${checksumLines.join("\n")}\n`,
  "utf8",
);

process.stdout.write(
  `Packaged ${manifest.files.length + 1} release assets in ${RELEASE_DIRECTORY}\n`,
);
