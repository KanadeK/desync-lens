import { createHash } from "node:crypto";

import { canonicalize } from "./canonical.js";

export function sha256(value) {
  const hash = createHash("sha256");
  if (value instanceof Uint8Array) {
    hash.update(value);
  } else {
    const payload = typeof value === "string" ? value : canonicalize(value);
    hash.update(payload, "utf8");
  }
  return `sha256:${hash.digest("hex")}`;
}

export function computeInitialHash(replay) {
  return sha256({
    format: replay.format,
    meta: replay.meta,
    state: replay.initial.state,
  });
}

export function computeFrameHash(previousHash, frame) {
  return sha256({
    previousHash,
    tick: frame.tick,
    input: frame.input,
    state: frame.state,
    events: frame.events ?? [],
  });
}
