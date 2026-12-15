# @inventory/access-host

Connect the access handlers to Better Auth sessions and D1.

## Use

```ts
import * as Host from "@inventory/access-host/Host"
```

## Boundaries

Authenticate at the host boundary and leave permission decisions to the domain.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Access.host.ts)
- [Sign-in and roles](../../../docs/auth.md)
