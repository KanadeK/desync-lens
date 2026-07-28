import { cloneJson } from "./canonical.js";
import { DesyncLensError } from "./errors.js";
import {
  computeFrameHash,
  computeInitialHash,
} from "./hash.js";

export const REPLAY_FORMAT = "desync-lens/replay@1";

export class ReplayRecorder {
  constructor({
    initialState,
    name = "unnamed-session",
    seed = 0,
    adapter = "unknown-adapter",
    createdAt = new Date().toISOString(),
    metadata = {},
  }) {
    if (initialState === undefined) {
      throw new DesyncLensError("ReplayRecorder requires initialState", {
        code: "MISSING_INITIAL_STATE",
      });
    }

    this.replay = {
      format: REPLAY_FORMAT,
      meta: {
        name,
        seed,
        adapter,
        createdAt,
        ...cloneJson(metadata),
      },
      initial: {
        state: cloneJson(initialState),
        hash: "",
      },
      frames: [],
      finalHash: "",
    };
    this.replay.initial.hash = computeInitialHash(this.replay);
    this.previousHash = this.replay.initial.hash;
  }

  record({ tick, input, state, events = [] }) {
    const expectedTick = this.replay.frames.length;
    if (tick !== expectedTick) {
      throw new DesyncLensError(
        `Expected tick ${expectedTick}, received ${String(tick)}`,
        {
          code: "NON_CONTIGUOUS_TICK",
          details: { expectedTick, tick },
        },
      );
    }

    const frame = {
      tick,
      input: cloneJson(input),
      state: cloneJson(state),
      events: cloneJson(events),
      previousHash: this.previousHash,
      hash: "",
    };
    frame.hash = computeFrameHash(this.previousHash, frame);
    this.replay.frames.push(frame);
    this.previousHash = frame.hash;
    return frame.hash;
  }

  finish() {
    this.replay.finalHash = this.previousHash;
    return cloneJson(this.replay);
  }
}

export function rehashReplay(replay) {
  const copy = cloneJson(replay);
  copy.initial.hash = computeInitialHash(copy);
  let previousHash = copy.initial.hash;
  for (const frame of copy.frames) {
    frame.previousHash = previousHash;
    frame.hash = computeFrameHash(previousHash, frame);
    previousHash = frame.hash;
  }
  copy.finalHash = previousHash;
  return copy;
}
