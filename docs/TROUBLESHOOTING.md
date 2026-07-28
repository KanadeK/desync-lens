# Troubleshooting and repair flow

Do not skip a red gate. Fix the narrow failure, rerun that command, then rerun
`npm run verify`.

## Repair loop

```text
failing command
      │
      ▼
capture exact exit + first error
      │
      ▼
apply the matching repair below
      │
      ▼
rerun only the failed command
      │
      ├─ still red ──► preserve artifacts and investigate the next error
      │
      └─ green
          │
          ▼
     npm run verify
          │
          ▼
 npm run release-check
```

## CLI exits

### Exit 2: valid desync

This is a product result, not a tool crash.

1. Generate `--html report.html`.
2. Inspect the first divergent tick, starting with input differences.
3. If input matches, inspect the shallowest state path.
4. Run `minimize` with baseline and candidate adapters.
5. Add the minimized input document as a regression fixture.

Use `--no-fail` only for an exploratory report job. Do not use it in the merge
gate that is meant to prevent desync.

### Exit 3: invalid replay or hash chain

Likely causes:

- someone edited replay JSON after capture;
- a frame was added, removed, or reordered;
- the capture process was interrupted while another tool was rewriting the
  same file;
- the file is not `desync-lens/replay@1`.

Repair: re-capture from the original adapter and inputs. Do not recompute hashes
on evidence you did not intentionally transform. `rehashReplay` is a library
operation for deliberate migration/tests, not forensic repair.

### Exit 64: usage error

Run `desync-lens --help`. Check required paths and remember that `compare`
accepts baseline and candidate as positional arguments.

### Exit 70: adapter or execution failure

Run the adapter module directly through a minimal import:

```bash
node -e "import('./game/desync-adapter.mjs').then(x => console.log(x.default?.name))"
```

Then check:

- `create` and `step` are exported;
- every returned value is JSON-serializable;
- numbers are finite;
- the adapter does not depend on a missing working directory or environment
  variable;
- async engine startup is awaited.

## Test or coverage failure

Run:

```bash
npm test
npm run coverage
```

The coverage gate is 90% lines, 90% functions, and 85% branches. Add a test for
the missing behavior; do not lower the threshold to ship. Node's final table
lists uncovered line ranges.

## Demo failure

Expected facts:

- full scenario first divergence: tick `3`;
- minimized active ticks: `0, 3`;
- baseline and candidate replays both pass `verify`;
- comparison exits `2`.

If those facts change, either the fixture stopped exercising the defect or core
comparison semantics changed. Review both adapters before updating expected
values.

## Packaging failure

Always invoke through npm:

```bash
npm run package
```

On Windows the script intentionally launches npm through `node` and
`npm_execpath`; it does not spawn `npm.cmd` from Node. If `npm_execpath` is
missing, the script was probably invoked directly.

After repair, confirm:

```bash
npm pack --dry-run
npm run package
```

`dist-release/SHA256SUMS.txt` must list the tarball, demo report, replay
evidence, comparison, minimization, and release manifest.

## Release-check failure

- **dirty worktree**: inspect `git status --short`; commit intended source and
  deterministic demo changes, remove unintended generated files.
- **identity mismatch**: set the local author to
  `KanadeK <121669563+KanadeK@users.noreply.github.com>` and repair history
  before publication.
- **unexpected contributor**: inspect `git shortlog -sne HEAD` and commit
  trailers; never hide a real contributor.
- **wrong remote**: set `origin` exactly to
  `https://github.com/KanadeK/desync-lens.git`.
- **tag mismatch in CI**: the release workflow requires `v` plus the exact
  `package.json` version.

## CI-only failure

1. Open the failed job and copy the first failing command.
2. Reproduce it on the same Node major.
3. For Windows path failures, avoid shell-built commands and use Node path APIs.
4. For line-ending failures, keep `.gitattributes` and regenerate the file.
5. Push the fix and wait for the new run; do not rerun a deterministic code
  failure without a change.
