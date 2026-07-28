# Adapter guide

An adapter lets Desync Lens drive the smallest headless slice of a real game.
Keep rendering, audio, platform APIs, and UI outside this boundary; keep the
rules that can cause the failure inside it.

## Contract

```js
export default {
  name: "project/scenario",
  version: "2.3.1",
  neutralInput: { horizontal: 0, jump: false },

  create({ seed, random, randomInt }) {
    return initialJsonState;
  },

  step({ state, input, tick, seed, random, randomInt }) {
    return {
      state: nextJsonState,
      events: [{ type: "optional-domain-event" }],
    };
  },

  // Optional: turn an engine object into JSON after every step.
  serialize(engineState) {
    return jsonState;
  },
};
```

`create` and `step` may be synchronous or asynchronous. `step` may return the
state directly when there are no events.

## JSON boundary

Captured values may contain null, booleans, finite numbers, strings, arrays,
and plain objects. Desync Lens rejects:

- `NaN`, `Infinity`, and `-Infinity`;
- `undefined`, functions, symbols, and bigint;
- sparse arrays;
- cyclic references;
- class instances unless `serialize` converts them.

This strict boundary prevents “successful” captures that cannot be replayed or
compared on another machine.

## Mutable engines

The runner gives `step` a detached copy of the last captured state. Mutation is
therefore allowed:

```js
step({ state, input }) {
  state.player.x += input.x;
  return state;
}
```

When your engine state is not plain JSON, retain the engine object inside the
adapter and return a stable snapshot from `serialize`. Avoid memory addresses,
unordered map iteration, and debug-only object IDs in that snapshot.

## RNG

Prefer the supplied RNG:

```js
const spread = randomInt(-3, 3);
const roll = random();
```

The stream is seeded once before `create` and continues through every `step`.
Do not mix it with `Math.random()`, wall time, locale-sensitive parsing, or an
engine RNG that was not seeded from the same input.

## Neutral input and minimization

The minimizer keeps tick count fixed and replaces candidate ticks with
`neutralInput`. It never deletes a tick, because compressing time changes many
simulations.

`neutralInput` can be a value:

```js
neutralInput: { moveX: 0, fire: false }
```

or a function when neutral shape varies:

```js
neutralInput({ tick }) {
  return { player: tick % 2, moveX: 0, fire: false };
}
```

The baseline and candidate should share the same neutral-input contract. An
empty object is the fallback, but explicit neutral input produces better
minimization.

## Engine bridge patterns

### Godot

Expose a headless scene or GDScript test entry that accepts JSON input and
returns JSON state. A small `.mjs` adapter can spawn the headless Godot command
once per scenario or communicate with a long-lived local bridge. Keep render
frames out of the deterministic tick.

### Unity

Put simulation rules in an assembly that can run outside Play Mode or expose a
batch-mode test harness. Serialize stable component data, not Unity instance
IDs.

### Unreal

Use a commandlet or automation test target for the simulation slice. Normalize
object paths and avoid transient package identifiers.

### Browser engines

Import the reducer or headless world directly. Avoid a browser unless DOM,
timing, or WebGL behavior is itself the failure under investigation.

## Adapter acceptance test

Before comparing versions, prove one adapter repeats:

1. Capture the same adapter, seed, and inputs twice.
2. Compare those two replays.
3. Require exit `0`.
4. Only then compare baseline and candidate implementations.

The repository's `adapter capture is deterministic` test demonstrates this
gate.
