# @beep/github-commands

Parse or neutralize GitHub Actions workflow commands before rendering output.

## Use

```ts
import * as WorkflowCommand from "@beep/github-commands/WorkflowCommand"
```

## Boundaries

Treat untrusted log lines as data. The runner interprets commands written to its output.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/WorkflowCommand.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
