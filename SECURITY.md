# Security policy

## Supported versions

Security fixes target the latest release.

## Reporting

Please use GitHub's private vulnerability reporting for
`KanadeK/desync-lens`. Do not open a public issue for a vulnerability that
could expose a user's local files or execute unexpected code.

## Execution boundary

- `verify`, `compare`, and report generation parse replay/config JSON only and
  do not execute replay contents.
- `capture` and `minimize` import adapter files explicitly supplied by the
  caller. Treat an untrusted adapter exactly like untrusted code.
- HTML reports contain no remote script or telemetry, but captured state may
  contain sensitive game or player data. Review before sharing.
- SHA-256 chains detect modification; they are not digital signatures.
