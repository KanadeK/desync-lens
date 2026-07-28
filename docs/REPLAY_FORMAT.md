# Replay format `desync-lens/replay@1`

The canonical schema is [`schemas/replay.schema.json`](../schemas/replay.schema.json).
Runtime validation additionally verifies contiguous ticks and every hash-chain
link.

## Shape

```json
{
  "format": "desync-lens/replay@1",
  "meta": {
    "name": "combat-regression-417",
    "seed": 417,
    "adapter": "my-game/headless",
    "createdAt": "2026-07-28T00:00:00.000Z",
    "adapterVersion": "1.4.0"
  },
  "initial": {
    "state": { "score": 0 },
    "hash": "sha256:..."
  },
  "frames": [
    {
      "tick": 0,
      "input": { "fire": true },
      "state": { "score": 100 },
      "events": [{ "type": "hit" }],
      "previousHash": "sha256:...",
      "hash": "sha256:..."
    }
  ],
  "finalHash": "sha256:..."
}
```

## Canonical JSON

Before hashing, objects are serialized with lexicographically sorted keys.
Arrays retain order. Numbers must be finite. Object key order in the source
file therefore does not change the hash, while array order and every value do.

## Hash construction

The initial hash is SHA-256 over canonical JSON containing:

```text
{ format, meta, state: initial.state }
```

Each frame hash is SHA-256 over:

```text
{ previousHash, tick, input, state, events }
```

`finalHash` equals the last frame hash, or the initial hash for a zero-frame
replay.

## What the chain guarantees

- Editing metadata invalidates the initial hash and downstream links.
- Editing input, state, events, tick, or order invalidates the affected frame
  and downstream links.
- Removing or inserting a frame breaks contiguous ticks and the chain.

The chain does not sign the replay and cannot prove who captured it.

## Forward compatibility

Readers must reject unknown `format` values. A future incompatible format will
use a new suffix such as `replay@2`; it will not silently reinterpret v1 data.
