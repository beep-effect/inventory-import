# @beep/repo-cli

Run repository checks, generate packages and inspect project documentation.

## Use

With the workspace binaries on PATH, run `beep-cli --help` to inspect the available options. From the repository root, run `bun run --cwd . beep docs check` to check documentation.

## Boundaries

Use the app CLI for application operations. Run repository commands from the checkout root.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/bin.main.ts)
- [Command reference](../../../../docs/commands.md)
