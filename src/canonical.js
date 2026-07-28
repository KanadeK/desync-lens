import { DesyncLensError } from "./errors.js";

function invalid(path, message) {
  throw new DesyncLensError(`Invalid JSON value at ${path}: ${message}`, {
    code: "INVALID_JSON_VALUE",
    details: { path, message },
  });
}

export function assertJsonValue(value, path = "$", seen = new Set()) {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      invalid(path, "numbers must be finite");
    }
    return;
  }

  if (typeof value !== "object") {
    invalid(path, `unsupported type ${typeof value}`);
  }

  if (seen.has(value)) {
    invalid(path, "cyclic references are not supported");
  }
  seen.add(value);

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value)) {
        invalid(`${path}[${index}]`, "sparse arrays are not supported");
      }
      assertJsonValue(value[index], `${path}[${index}]`, seen);
    }
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      invalid(path, "only plain objects are supported");
    }
    for (const [key, child] of Object.entries(value)) {
      assertJsonValue(child, `${path}.${key}`, seen);
    }
  }

  seen.delete(value);
}

function canonicalFragment(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((child) => canonicalFragment(child)).join(",")}]`;
  }
  const keys = Object.keys(value).sort((left, right) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${canonicalFragment(value[key])}`)
    .join(",")}}`;
}

export function canonicalize(value) {
  assertJsonValue(value);
  return canonicalFragment(value);
}

export function cloneJson(value) {
  return JSON.parse(canonicalize(value));
}

export function jsonEqual(left, right) {
  return canonicalize(left) === canonicalize(right);
}
