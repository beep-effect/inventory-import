# @beep/git

Read a git repository's state, history, notes, config and submodules as a typed Effect service

## Use

```ts
import { Git } from "@beep/git/Git"
```

## Boundaries

Every call spawns `git` through the platform's child-process layer with a bounded output and a timeout; tests swap in
`Git.layerTest` or a scripted spawner instead of a real process. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite, and
`bun run test:slow` for the integration tests, which run a real `git`.

## Related docs

- [Entry point](./src/Git.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
