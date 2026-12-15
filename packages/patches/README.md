# @inventory/patches

Reproduce a dependency defect and check the patch installed by Bun.

## Use

There is no public API for other packages to import. Run `bun run test` here to exercise the regression cases against the installed dependencies.

## Boundaries

Each patch covers one upstream defect. Keep its regression test beside the other patch tests.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Manifest](package.json)
- [Dependency patches](../../docs/patches.md)
