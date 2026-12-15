# @beep/nlp-mcp

Serve the wink NLP toolkit and streaming file tools over text, JSON Lines and datasets as a stdio MCP server.

## Use

```ts
import * as Server from "@beep/nlp-mcp/Server"
```

## Boundaries

Runs over stdio; the host process decides which files the streaming tools may read.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Server.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
