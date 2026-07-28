import { normalizeCompareConfig } from "./config.js";

function encodePointerSegment(segment) {
  return String(segment).replaceAll("~", "~0").replaceAll("/", "~1");
}

function pointerSegments(pointer) {
  if (pointer === "" || pointer === "/") {
    return [];
  }
  return pointer
    .replace(/^\//, "")
    .split("/")
    .map((segment) => segment.replaceAll("~1", "/").replaceAll("~0", "~"));
}

export function pointerPatternMatches(pattern, pointer) {
  const patternParts = pointerSegments(pattern);
  const pointerParts = pointerSegments(pointer);

  function visit(patternIndex, pointerIndex) {
    if (patternIndex === patternParts.length) {
      return pointerIndex === pointerParts.length;
    }
    const part = patternParts[patternIndex];
    if (part === "**") {
      if (patternIndex === patternParts.length - 1) {
        return true;
      }
      for (
        let nextPointerIndex = pointerIndex;
        nextPointerIndex <= pointerParts.length;
        nextPointerIndex += 1
      ) {
        if (visit(patternIndex + 1, nextPointerIndex)) {
          return true;
        }
      }
      return false;
    }
    if (pointerIndex >= pointerParts.length) {
      return false;
    }
    if (part !== "*" && part !== pointerParts[pointerIndex]) {
      return false;
    }
    return visit(patternIndex + 1, pointerIndex + 1);
  }

  return visit(0, 0);
}

function valueType(value) {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  return typeof value;
}

function toleranceForPath(path, config) {
  for (const tolerance of config.tolerances) {
    if (pointerPatternMatches(tolerance.path, path)) {
      return tolerance;
    }
  }
  return config.numericTolerance;
}

function numbersEqual(left, right, path, config) {
  const tolerance = toleranceForPath(path, config);
  const delta = Math.abs(left - right);
  const scale = Math.max(Math.abs(left), Math.abs(right));
  const allowed = Math.max(
    tolerance.absolute,
    tolerance.relative * scale,
  );
  return delta <= allowed;
}

export function diffValues(
  expected,
  actual,
  {
    basePath = "",
    config: rawConfig = {},
    maxDiffs = undefined,
  } = {},
) {
  const config = normalizeCompareConfig(rawConfig);
  const limit = maxDiffs ?? config.maxDiffsPerScope;
  const differences = [];
  let truncated = false;

  const ignored = (path) =>
    config.ignore.some((pattern) => pointerPatternMatches(pattern, path));

  const addDifference = (difference) => {
    if (differences.length >= limit) {
      truncated = true;
      return;
    }
    differences.push(difference);
  };

  const visit = (left, right, path) => {
    if (truncated || ignored(path)) {
      return;
    }

    const leftType = valueType(left);
    const rightType = valueType(right);
    if (leftType !== rightType) {
      addDifference({
        path,
        kind: "type",
        expectedType: leftType,
        actualType: rightType,
        expected: left,
        actual: right,
      });
      return;
    }

    if (leftType === "number") {
      if (!numbersEqual(left, right, path, config)) {
        addDifference({
          path,
          kind: "changed",
          expected: left,
          actual: right,
          delta: right - left,
        });
      }
      return;
    }

    if (
      leftType === "string" ||
      leftType === "boolean" ||
      leftType === "null"
    ) {
      if (left !== right) {
        addDifference({
          path,
          kind: "changed",
          expected: left,
          actual: right,
        });
      }
      return;
    }

    if (leftType === "array") {
      const length = Math.max(left.length, right.length);
      for (let index = 0; index < length; index += 1) {
        const childPath = `${path}/${index}`;
        if (index >= left.length) {
          if (!ignored(childPath)) {
            addDifference({
              path: childPath,
              kind: "added",
              actual: right[index],
            });
          }
        } else if (index >= right.length) {
          if (!ignored(childPath)) {
            addDifference({
              path: childPath,
              kind: "removed",
              expected: left[index],
            });
          }
        } else {
          visit(left[index], right[index], childPath);
        }
        if (truncated) {
          return;
        }
      }
      return;
    }

    const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort();
    for (const key of keys) {
      const childPath = `${path}/${encodePointerSegment(key)}`;
      if (!Object.hasOwn(left, key)) {
        if (!ignored(childPath)) {
          addDifference({
            path: childPath,
            kind: "added",
            actual: right[key],
          });
        }
      } else if (!Object.hasOwn(right, key)) {
        if (!ignored(childPath)) {
          addDifference({
            path: childPath,
            kind: "removed",
            expected: left[key],
          });
        }
      } else {
        visit(left[key], right[key], childPath);
      }
      if (truncated) {
        return;
      }
    }
  };

  visit(expected, actual, basePath);
  return { differences, truncated };
}
