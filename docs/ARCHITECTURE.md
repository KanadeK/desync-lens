# Architecture

Desync Lens keeps simulation execution, evidence, comparison policy, and
presentation separate. That makes each boundary testable and lets teams adopt
only the pieces they need.

```text
adapter + seed + inputs
          │
          ▼
  deterministic runner ──► ReplayRecorder ──► replay@1 JSON
                                                │
                           verify SHA-256 chain ◄┤
                                                │
 baseline replay + candidate replay + policy ───┘
                         │
                         ▼
               structural comparison
           input │ state │ events │ length
                         │
             first divergent tick
               │                  │
               ▼                  ▼
      JSON / stable exit     self-contained HTML

 baseline adapter + candidate adapter + inputs
                         │
                         ▼
               delta-debug minimizer
                         │
                         ▼
                 1-minimal input
```

## Modules

| Module | Responsibility |
| --- | --- |
| `src/adapter.js` | Loads explicitly selected ECMAScript adapters, supplies seeded RNG, and runs input ticks. |
| `src/replay.js` | Records immutable JSON snapshots and constructs the hash chain. |
| `src/schema.js` | Performs structural and cryptographic replay validation without a schema dependency. |
| `src/diff.js` | Produces JSON Pointer differences with wildcard ignores and numeric tolerances. |
| `src/compare.js` | Aligns frames, finds the first divergence, classifies the likely fault, and preserves bounded evidence. |
| `src/minimize.js` | Replaces chunks of active ticks with neutral input and replays both adapters until the trigger is 1-minimal. |
| `src/report.js` | Renders a portable HTML report with no external runtime. |
| `src/cli.js` | Defines commands, stable exit codes, and machine/human output. |
| `src/action.js` | Maps the same comparison core into GitHub Action inputs, outputs, errors, and job summaries. |

## Determinism boundary

The runner controls one RNG stream and gives the adapter `random()` and
`randomInt()`. It does not intercept `Math.random`, wall time, threading, GPU
work, or filesystem state. An adapter that touches those sources can still be
captured, but repeatability is the adapter's responsibility.

This explicit boundary is deliberate: silently patching globals can make a test
look deterministic while production remains nondeterministic.

## Data ownership

Adapters receive a detached JSON copy of the prior state. They may mutate that
copy or return a new object. The recorder canonicalizes and clones the result
before hashing, so later adapter mutations cannot rewrite prior evidence.

## Complexity

- Capture: `O(frames × serialized state size)`.
- Verify: `O(total replay bytes)`.
- Compare: `O(total compared JSON nodes)`. It scans in tick order because a
  divergence can later reconverge; binary search would not be sound.
- Minimize: delta debugging needs multiple full replays. Worst-case attempts are
  scenario-dependent; the result records the exact attempt count.

## Trust model

Hash chaining detects accidental or deliberate replay edits after capture. It
does not authenticate who produced the replay. Use signed commits, release
signatures, or an external attestation when provenance must be cryptographic.
