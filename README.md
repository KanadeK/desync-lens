<p align="center">
  <img src="docs/assets/hero.svg" alt="Desync Lens — find the first crack in the timeline" width="100%">
</p>

<p align="center">
  <a href="https://github.com/KanadeK/desync-lens/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/KanadeK/desync-lens/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/KanadeK/desync-lens/actions/workflows/security.yml"><img alt="Security" src="https://github.com/KanadeK/desync-lens/actions/workflows/security.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-9bf57d"></a>
  <img alt="zero runtime dependencies" src="https://img.shields.io/badge/runtime%20dependencies-0-4de3ff">
  <a href="README.zh-CN.md"><img alt="简体中文" src="https://img.shields.io/badge/README-简体中文-ba8cff"></a>
</p>

Desync Lens is an engine-agnostic replay forensics toolkit for deterministic
games and simulations. It captures hash-chained evidence, finds the first tick
where two runs separate, explains the changed JSON paths, removes irrelevant
inputs, and produces a self-contained HTML report for humans and CI.

It is not a screen recorder and it does not pretend to make a nondeterministic
game deterministic. You provide a tiny adapter around your real simulation;
Desync Lens makes the resulting failure reproducible and reviewable.

[Open the live forensic report](https://kanadek.github.io/desync-lens/) ·
[Read the adapter guide](docs/ADAPTER_GUIDE.md) ·
[查看中文说明](README.zh-CN.md)

## Why it exists

“It desynced somewhere after wave 12” is not a useful bug report. A useful bug
report says:

```text
DESYNC tick=3
visible_diffs=3
category=mixed
/state/ship/cooldown     expected 3, actual 0
/state/ship/shotsFired   expected 2, actual 1
/events/0                removed {"type":"shot-fired","shotId":"shot-1"}
```

The bundled Asteroid Patrol simulation contains a real cooldown off-by-one
defect. The full 20-tick scenario first diverges at tick 3. The minimizer then
replays both implementations repeatedly and proves that only the fire inputs at
ticks 0 and 3 are needed.

## Five-minute proof

Requirements: Node.js 20 or newer. There are no runtime or development package
dependencies.

```bash
git clone https://github.com/KanadeK/desync-lens.git
cd desync-lens
npm install
npm run demo
node ./bin/desync-lens.js verify examples/generated/baseline.replay.json
node ./bin/desync-lens.js compare \
  examples/generated/baseline.replay.json \
  examples/generated/candidate.replay.json \
  --html examples/generated/report.html
```

The final command intentionally exits `2`: the fixture is a proven desync, not
a green smoke test. Open `examples/generated/report.html` locally to inspect the
evidence.

<p align="center">
  <img src="docs/assets/report-preview.png" alt="Desync Lens forensic report showing tick 3 as the first divergence" width="100%">
</p>

Install the released CLI directly from GitHub:

```bash
npm install --global \
  https://github.com/KanadeK/desync-lens/releases/download/v0.1.0/desync-lens-0.1.0.tgz
desync-lens demo --out ./desync-demo
```

## What is real

| Capability | What it does |
| --- | --- |
| Capture | Runs your actual adapter and input stream; records initial state, every input, state, event, and contiguous tick. |
| Integrity | Chains each frame with SHA-256. Editing any captured value invalidates that frame and every downstream link. |
| First-divergence analysis | Separately diffs input, state, events, and missing frames with JSON Pointer paths. |
| Comparison policy | Supports recursive path ignores plus global and path-specific absolute/relative numeric tolerances. |
| Input minimization | Uses delta debugging and real replays to replace irrelevant ticks with neutral input until the reproducer is 1-minimal. |
| Human report | Writes one portable HTML file with timeline, hashes, filters, diagnosis, and no CDN or telemetry. |
| Automation | Uses stable exits (`0` sync, `2` desync, `3` invalid evidence) and ships as a dependency-free GitHub Action. |

## Adapter contract

An adapter is an ECMAScript module with `create` and `step`. State, input, and
events must be JSON-serializable.

```js
export default {
  name: "my-game/headless",
  version: "1.4.0",
  neutralInput: { moveX: 0, fire: false },

  create({ seed, random }) {
    return { seed, player: { x: 0 }, enemyX: 10 + random() * 2 };
  },

  step({ state, input, tick, randomInt }) {
    state.player.x += input.moveX;
    const events = input.fire
      ? [{ type: "shot", spread: randomInt(-2, 2), tick }]
      : [];
    return { state, events };
  },
};
```

Capture a replay:

```bash
desync-lens capture \
  --adapter ./game/desync-adapter.mjs \
  --inputs ./repros/issue-417.inputs.json \
  --seed 417 \
  --out ./repros/issue-417.replay.json
```

See [the complete adapter guide](docs/ADAPTER_GUIDE.md) for mutable state,
custom serialization, RNG boundaries, and engine bridge patterns.

## Commands and exit contracts

```text
desync-lens capture   --adapter FILE --inputs FILE --out FILE [--seed VALUE]
desync-lens compare   BASELINE CANDIDATE [--config FILE] [--html FILE]
desync-lens verify    REPLAY
desync-lens minimize  --baseline-adapter FILE --candidate-adapter FILE
                      --inputs FILE --out FILE [--report FILE]
desync-lens demo      [--out DIRECTORY]
```

| Exit | Meaning | Typical repair |
| ---: | --- | --- |
| `0` | Replays match, capture/verify succeeded, or minimization produced a reproducer. | None. |
| `2` | Valid replays diverge. | Open the HTML report and inspect the first tick. |
| `3` | Replay JSON or hash chain is invalid. | Re-capture; do not “fix” evidence by editing its hashes. |
| `64` | CLI usage is invalid. | Run `desync-lens --help`. |
| `70` | Adapter, filesystem, or internal execution failed. | Follow [troubleshooting](docs/TROUBLESHOOTING.md). |

## Comparison policy

`examples/compare.config.json` shows every option:

```json
{
  "ignore": ["/state/debug/**", "/events/*/wallClock"],
  "numericTolerance": { "absolute": 0.000001, "relative": 0 },
  "tolerances": [
    {
      "path": "/state/entities/*/position/*",
      "absolute": 0.0001,
      "relative": 0.000001
    }
  ]
}
```

Ignores and tolerances affect comparison only. Stored evidence and its hash
chain are never rewritten.

## GitHub Actions

```yaml
- uses: KanadeK/desync-lens@v0.1.0
  id: replay
  with:
    baseline: test/replays/combat-baseline.replay.json
    candidate: test-output/combat-candidate.replay.json
    config: test/replays/desync-lens.config.json
    report: test-output/desync-report.html

- uses: actions/upload-artifact@v4
  if: always()
  with:
    name: desync-report
    path: test-output/desync-report.html
```

The action writes a job summary and exposes `match`,
`first-divergence-tick`, `difference-count`, and `report`.

## Acceptance commands

```bash
npm test                 # functional and failure-path tests
npm run coverage         # 90% lines / 90% functions / 85% branches minimum
npm run demo             # deterministic evidence and 1-minimal repro
npm run benchmark        # 2 × 1,000-frame regression budget
npm run lint             # syntax, JSON, formatting, package consistency
npm run secret-scan      # committed-text credential patterns
npm run verify           # all gates plus npm pack dry run
npm run package          # release tarball, demo evidence, SHA256SUMS
npm run release-check    # clean tree, identity, contributors, remote, all gates
```

If any command fails, use the exact symptom-to-fix table in
[docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md); rerun the failed command,
then rerun `npm run verify`. CI never skips failed tests and the known-bug demo
must continue to exit `2`.

## Design and trust boundaries

- The CLI never evaluates code from replay JSON. Only an adapter path you
  explicitly pass to `capture` or `minimize` is imported.
- Reports contain no remote scripts, fonts, analytics, or network requests.
- Replay hashes prove evidence integrity, not author identity. Sign artifacts
  separately when that matters.
- Numeric tolerances are explicit policy, never an implicit float rounding
  trick.
- The format is versioned and documented in
  [docs/REPLAY_FORMAT.md](docs/REPLAY_FORMAT.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Adapter guide](docs/ADAPTER_GUIDE.md)
- [Replay format](docs/REPLAY_FORMAT.md)
- [Benchmark](docs/BENCHMARK.md)
- [Competitor and gap scan](docs/COMPETITOR_SCAN.md)
- [Troubleshooting and repair flow](docs/TROUBLESHOOTING.md)
- [Release checklist](docs/RELEASE_CHECKLIST.md)
- [Security policy](SECURITY.md)
- [Contributing](CONTRIBUTING.md)

## License

MIT © 2026 KanadeK
