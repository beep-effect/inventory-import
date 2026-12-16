# @beep/m365-mcp

Model Context Protocol servers for Microsoft 365 over stdio: read-only driver tools, and an outbox for one mailbox.

## Use

```ts
import * as Server from "@beep/m365-mcp/Server"
```

## Boundaries

Serves over stdio and reaches Microsoft 365 through `@beep/m365`. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Server.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
