import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

export function run(command, args, options = {}) {
  const environment = { ...process.env };
  for (const [key, value] of Object.entries(options.env ?? {})) {
    for (const existingKey of Object.keys(environment)) {
      if (existingKey.toLowerCase() === key.toLowerCase()) {
        delete environment[existingKey];
      }
    }
    environment[key] = value;
  }
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? process.cwd(),
    encoding: "utf8",
    env: environment,
    stdio: options.capture ? "pipe" : "inherit",
    shell: false,
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0 && !options.allowFailure) {
    const detail = options.capture
      ? `\n${result.stdout ?? ""}${result.stderr ?? ""}`
      : "";
    throw new Error(
      `${command} ${args.join(" ")} exited with ${result.status}${detail}`,
    );
  }
  return result;
}

export function npm(args, options = {}) {
  const npmExecPath = process.env.npm_execpath;
  if (!npmExecPath) {
    throw new Error(
      "npm_execpath is unavailable. Run this command through npm run so Windows uses Node to invoke npm safely.",
    );
  }
  return run(process.execPath, [npmExecPath, ...args], {
    ...options,
    env: {
      npm_config_cache:
        options.env?.npm_config_cache ??
        resolve(".tmp", "npm-cache"),
      ...options.env,
    },
  });
}

export function git(args, options = {}) {
  return run("git", args, options);
}
