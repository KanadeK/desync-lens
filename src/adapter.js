import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";

import { cloneJson } from "./canonical.js";
import { DesyncLensError } from "./errors.js";
import { ReplayRecorder } from "./replay.js";
import { createRng } from "./rng.js";

function normalizeAdapter(moduleNamespace, source) {
  const adapter = moduleNamespace.default ?? moduleNamespace.adapter ?? moduleNamespace;
  if (!adapter || typeof adapter.create !== "function" || typeof adapter.step !== "function") {
    throw new DesyncLensError(
      `Adapter ${source} must export create(context) and step(context) functions`,
      {
        code: "INVALID_ADAPTER",
        details: { source },
      },
    );
  }
  return adapter;
}

export async function loadAdapter(path) {
  const absolutePath = resolve(path);
  let moduleNamespace;
  try {
    moduleNamespace = await import(pathToFileURL(absolutePath).href);
  } catch (error) {
    throw new DesyncLensError(`Cannot load adapter ${absolutePath}: ${error.message}`, {
      code: "INVALID_ADAPTER",
      details: { path: absolutePath },
    });
  }
  return {
    adapter: normalizeAdapter(moduleNamespace, absolutePath),
    path: absolutePath,
  };
}

export async function readInputs(path) {
  let parsed;
  try {
    parsed = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new DesyncLensError(`Cannot read inputs ${path}: ${error.message}`, {
      code: "INVALID_INPUTS",
      details: { path },
    });
  }
  const inputs = Array.isArray(parsed) ? parsed : parsed.inputs;
  if (!Array.isArray(inputs)) {
    throw new DesyncLensError(
      `Inputs ${path} must be an array or an object with an inputs array`,
      {
        code: "INVALID_INPUTS",
        details: { path },
      },
    );
  }
  return {
    inputs: cloneJson(inputs),
    metadata:
      !Array.isArray(parsed) && parsed.metadata && typeof parsed.metadata === "object"
        ? cloneJson(parsed.metadata)
        : {},
  };
}

function randomContext(rng) {
  return {
    random: () => rng.next(),
    randomInt: (minimum, maximum) => rng.integer(minimum, maximum),
  };
}

function normalizeStepResult(result, tick) {
  if (result === undefined) {
    throw new DesyncLensError(`Adapter returned undefined at tick ${tick}`, {
      code: "INVALID_ADAPTER_RESULT",
      details: { tick },
    });
  }
  if (
    result &&
    typeof result === "object" &&
    !Array.isArray(result) &&
    Object.hasOwn(result, "state")
  ) {
    return {
      state: result.state,
      events: result.events ?? [],
    };
  }
  return {
    state: result,
    events: [],
  };
}

export async function runAdapter({
  adapter,
  inputs,
  seed = 1,
  name = "capture",
  createdAt = new Date().toISOString(),
  metadata = {},
}) {
  const rng = createRng(seed);
  const adapterName = adapter.name ?? "anonymous-adapter";
  const initialResult = await adapter.create({
    seed,
    ...randomContext(rng),
  });
  const initialState =
    initialResult &&
    typeof initialResult === "object" &&
    !Array.isArray(initialResult) &&
    Object.hasOwn(initialResult, "state")
      ? initialResult.state
      : initialResult;
  if (initialState === undefined) {
    throw new DesyncLensError("Adapter create() returned undefined", {
      code: "INVALID_ADAPTER_RESULT",
    });
  }

  const recorder = new ReplayRecorder({
    initialState,
    name,
    seed,
    adapter: adapterName,
    createdAt,
    metadata: {
      adapterVersion: adapter.version ?? "unversioned",
      ...metadata,
    },
  });

  let state = cloneJson(initialState);
  for (let tick = 0; tick < inputs.length; tick += 1) {
    const input = cloneJson(inputs[tick]);
    const result = normalizeStepResult(
      await adapter.step({
        state: cloneJson(state),
        input,
        tick,
        seed,
        ...randomContext(rng),
      }),
      tick,
    );
    state =
      typeof adapter.serialize === "function"
        ? await adapter.serialize(result.state)
        : result.state;
    recorder.record({
      tick,
      input,
      state,
      events: result.events,
    });
  }

  return recorder.finish();
}

export async function captureFromPaths({
  adapterPath,
  inputsPath,
  seed = 1,
  name = undefined,
  createdAt = new Date().toISOString(),
  metadata = {},
}) {
  const [{ adapter }, inputData] = await Promise.all([
    loadAdapter(adapterPath),
    readInputs(inputsPath),
  ]);
  return runAdapter({
    adapter,
    inputs: inputData.inputs,
    seed,
    name: name ?? inputData.metadata.name ?? "capture",
    createdAt,
    metadata: {
      ...inputData.metadata,
      ...metadata,
    },
  });
}

export function neutralInputFor(adapter, tick) {
  if (typeof adapter.neutralInput === "function") {
    return cloneJson(adapter.neutralInput({ tick }));
  }
  if (Object.hasOwn(adapter, "neutralInput")) {
    return cloneJson(adapter.neutralInput);
  }
  return {};
}
