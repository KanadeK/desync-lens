import { readFile } from "node:fs/promises";

import { git, npm } from "./process.mjs";

const argumentsSet = new Set(process.argv.slice(2));
const allowNoRemote = argumentsSet.has("--allow-no-remote");
const requireTag = argumentsSet.has("--require-tag");
const packageJson = JSON.parse(await readFile("package.json", "utf8"));
const expectedIdentity =
  "KanadeK <121669563+KanadeK@users.noreply.github.com>";

if (Number(process.versions.node.split(".")[0]) < 20) {
  throw new Error(`Node 20+ is required, received ${process.version}`);
}

npm(["run", "verify"]);
npm(["run", "package"]);

const status = git(["status", "--porcelain"], { capture: true }).stdout.trim();
if (status) {
  throw new Error(`Release gate requires a clean worktree:\n${status}`);
}

const branch = git(["branch", "--show-current"], { capture: true }).stdout.trim();
if (branch !== "main" && !(requireTag && branch === "")) {
  throw new Error(`Release gate expects main, received ${branch || "(detached)"}`);
}

const identities = git(
  ["log", "--format=%an <%ae>|%cn <%ce>", "HEAD"],
  { capture: true },
)
  .stdout.trim()
  .split(/\r?\n/)
  .filter(Boolean);
for (const identity of identities) {
  const [author, committer] = identity.split("|");
  if (author !== expectedIdentity || committer !== expectedIdentity) {
    throw new Error(`Unexpected commit identity: ${identity}`);
  }
}

const messages = git(["log", "--format=%B", "HEAD"], { capture: true }).stdout;
if (/^Co-authored-by:/im.test(messages)) {
  throw new Error("Co-authored-by trailer found in release history");
}

const shortlog = git(["shortlog", "-sne", "HEAD"], {
  capture: true,
}).stdout.trim();
if (!shortlog.includes(expectedIdentity) || shortlog.split(/\r?\n/).length !== 1) {
  throw new Error(`Unexpected contributor shortlog:\n${shortlog}`);
}

const remote = git(["remote", "get-url", "origin"], {
  capture: true,
  allowFailure: true,
});
if (remote.status !== 0) {
  if (!allowNoRemote) {
    throw new Error("origin remote is required before release");
  }
} else if (
  !/^https:\/\/github\.com\/KanadeK\/desync-lens(?:\.git)?$/i.test(
    remote.stdout.trim(),
  )
) {
  throw new Error(`Unexpected origin: ${remote.stdout.trim()}`);
}

if (requireTag) {
  const expectedTag = `v${packageJson.version}`;
  const tags = git(["tag", "--points-at", "HEAD"], { capture: true })
    .stdout.trim()
    .split(/\r?\n/);
  if (!tags.includes(expectedTag)) {
    throw new Error(`HEAD must carry ${expectedTag}`);
  }
}

process.stdout.write(
  [
    "Release check passed.",
    `version=${packageJson.version}`,
    `branch=${branch || "detached-tag"}`,
    `identity=${expectedIdentity}`,
    `shortlog=${shortlog}`,
    "",
  ].join("\n"),
);
