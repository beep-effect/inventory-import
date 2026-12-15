# @beep/mcp-kit

Build an MCP host that can select tools by caller and credential.

## Use

```ts
import * as McpCaller from "@beep/mcp-kit/McpCaller"
```

## Boundaries

The host supplies credentials and decides which fields a caller can access.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/McpCaller.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
