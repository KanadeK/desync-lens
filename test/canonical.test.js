import assert from "node:assert/strict";
import test from "node:test";

import {
  assertJsonValue,
  canonicalize,
  cloneJson,
  jsonEqual,
} from "../src/canonical.js";
import { sha256 } from "../src/hash.js";

test("canonicalize sorts object keys recursively", () => {
  assert.equal(
    canonicalize({ z: 1, a: { y: 2, b: 3 }, list: [{ q: 1, a: 2 }] }),
    '{"a":{"b":3,"y":2},"list":[{"a":2,"q":1}],"z":1}',
  );
});

test("cloneJson creates a detached canonical JSON copy", () => {
  const source = { nested: { value: 3 }, items: [true, null] };
  const copy = cloneJson(source);
  copy.nested.value = 9;
  assert.equal(source.nested.value, 3);
  assert.ok(jsonEqual(source, { items: [true, null], nested: { value: 3 } }));
});

test("assertJsonValue rejects non-finite, cyclic, sparse, and class values", () => {
  assert.throws(() => assertJsonValue(Number.NaN), /finite/);
  const cyclic = {};
  cyclic.self = cyclic;
  assert.throws(() => assertJsonValue(cyclic), /cyclic/);
  const sparse = [];
  sparse[2] = 1;
  assert.throws(() => assertJsonValue(sparse), /sparse/);
  assert.throws(() => assertJsonValue(new Date()), /plain objects/);
  assert.throws(() => assertJsonValue(undefined), /unsupported type/);
});

test("sha256 hashes text and raw bytes without encoding ambiguity", () => {
  const expected =
    "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
  assert.equal(sha256("abc"), expected);
  assert.equal(sha256(new TextEncoder().encode("abc")), expected);
});
