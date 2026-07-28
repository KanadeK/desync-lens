import { assertJsonValue } from "./canonical.js";
import {
  computeFrameHash,
  computeInitialHash,
} from "./hash.js";
import { REPLAY_FORMAT } from "./replay.js";

function issue(code, path, message) {
  return { code, path, message };
}

export function validateReplay(replay, { verifyHashes = true } = {}) {
  const errors = [];

  try {
    assertJsonValue(replay);
  } catch (error) {
    errors.push(
      issue(
        error.code ?? "INVALID_JSON_VALUE",
        error.details?.path ?? "$",
        error.message,
      ),
    );
    return { ok: false, errors, frameCount: 0 };
  }

  if (!replay || typeof replay !== "object" || Array.isArray(replay)) {
    errors.push(issue("TYPE", "$", "replay must be an object"));
    return { ok: false, errors, frameCount: 0 };
  }
  if (replay.format !== REPLAY_FORMAT) {
    errors.push(
      issue(
        "FORMAT",
        "/format",
        `expected ${REPLAY_FORMAT}, received ${String(replay.format)}`,
      ),
    );
  }
  const metaIsObject =
    replay.meta && typeof replay.meta === "object" && !Array.isArray(replay.meta);
  if (!metaIsObject) {
    errors.push(issue("TYPE", "/meta", "meta must be an object"));
  } else {
    for (const field of ["name", "adapter", "createdAt"]) {
      if (typeof replay.meta[field] !== "string" || replay.meta[field].length === 0) {
        errors.push(issue("REQUIRED", `/meta/${field}`, `${field} must be a string`));
      }
    }
    if (!Object.hasOwn(replay.meta, "seed")) {
      errors.push(issue("REQUIRED", "/meta/seed", "seed is required"));
    }
  }
  const initialIsObject =
    replay.initial &&
    typeof replay.initial === "object" &&
    !Array.isArray(replay.initial);
  const initialHasState =
    initialIsObject && Object.hasOwn(replay.initial, "state");
  if (!initialIsObject || !initialHasState) {
    errors.push(issue("REQUIRED", "/initial", "initial.state is required"));
  }
  if (!Array.isArray(replay.frames)) {
    errors.push(issue("TYPE", "/frames", "frames must be an array"));
    return { ok: false, errors, frameCount: 0 };
  }

  let previousHash =
    initialIsObject && typeof replay.initial.hash === "string"
      ? replay.initial.hash
      : null;
  if (verifyHashes && metaIsObject && initialHasState) {
    try {
      const expectedInitialHash = computeInitialHash(replay);
      if (replay.initial.hash !== expectedInitialHash) {
        errors.push(
          issue("HASH", "/initial/hash", "initial hash does not match replay header"),
        );
      }
      previousHash = expectedInitialHash;
    } catch (error) {
      errors.push(
        issue("HASH_INPUT", "/initial", `initial data cannot be hashed: ${error.message}`),
      );
      previousHash = null;
    }
  }

  replay.frames.forEach((frame, index) => {
    const path = `/frames/${index}`;
    if (!frame || typeof frame !== "object" || Array.isArray(frame)) {
      errors.push(issue("TYPE", path, "frame must be an object"));
      return;
    }
    if (frame.tick !== index) {
      errors.push(
        issue("TICK", `${path}/tick`, `expected contiguous tick ${index}`),
      );
    }
    for (const field of ["input", "state"]) {
      if (!Object.hasOwn(frame, field)) {
        errors.push(issue("REQUIRED", `${path}/${field}`, `${field} is required`));
      }
    }
    if (!Array.isArray(frame.events)) {
      errors.push(issue("TYPE", `${path}/events`, "events must be an array"));
    }
    const hasHashablePayload =
      previousHash !== null &&
      Object.hasOwn(frame, "input") &&
      Object.hasOwn(frame, "state") &&
      Array.isArray(frame.events);
    if (verifyHashes && hasHashablePayload) {
      if (frame.previousHash !== previousHash) {
        errors.push(
          issue(
            "HASH_CHAIN",
            `${path}/previousHash`,
            "previousHash does not match the prior frame",
          ),
        );
      }
      const expectedHash = computeFrameHash(previousHash, frame);
      if (frame.hash !== expectedHash) {
        errors.push(issue("HASH", `${path}/hash`, "frame hash does not match payload"));
      }
      previousHash = expectedHash;
    } else if (typeof frame.hash === "string") {
      previousHash = frame.hash;
    }
  });

  if (previousHash !== null && replay.finalHash !== previousHash) {
    errors.push(
      issue("FINAL_HASH", "/finalHash", "finalHash does not match the hash chain"),
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    frameCount: replay.frames.length,
    finalHash: replay.finalHash,
  };
}
