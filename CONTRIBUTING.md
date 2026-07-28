# Contributing

Issues with a compact replay, adapter, and input stream are especially useful.
Do not attach proprietary game state or player data without permission.

## Development

```bash
npm install
npm run verify
```

The project intentionally has zero package dependencies. Prefer Node standard
library APIs and keep reports self-contained.

For behavior changes:

1. add a failing test or deterministic fixture;
2. implement the smallest change;
3. test both success and failure exits;
4. update the relevant format or adapter documentation;
5. run `npm run verify`.

Do not weaken replay validation, silently ignore malformed data, or add
`--no-fail` to CI acceptance paths.

## Commit scope

Use focused commits with an imperative summary. Preserve real authorship and do
not add contributor trailers for tools that did not author the change.
