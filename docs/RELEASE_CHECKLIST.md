# Release checklist

## Local evidence

- [ ] `npm ci`
- [ ] `npm run verify`
- [ ] `npm run package`
- [ ] both demo replays pass `verify`
- [ ] known-bug comparison exits exactly `2`
- [ ] `dist-release/SHA256SUMS.txt` verifies every listed asset
- [ ] `npm run release-check`

## Source and identity

- [ ] worktree is clean
- [ ] branch is `main`
- [ ] `git shortlog -sne HEAD` contains only intended contributors
- [ ] every author and committer is expected
- [ ] no accidental `Co-authored-by` trailer
- [ ] version matches `CHANGELOG.md`
- [ ] tag is annotated and named `v<version>`

## GitHub

- [ ] repository is public
- [ ] description, homepage, topics, license, issues, and Discussions are correct
- [ ] remote main SHA equals local main SHA
- [ ] CI and Security workflows pass
- [ ] Pages deployment responds successfully
- [ ] Release tag and target SHA match
- [ ] release assets and SHA-256 manifest are present
- [ ] Contributors API contains only intended contributors
- [ ] install from the release tarball in a clean directory

## Announcement

- [ ] release notes explain the real demo and exit codes
- [ ] links use public URLs
- [ ] Gmail notification is sent only after all online checks pass
