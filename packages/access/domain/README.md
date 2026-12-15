# @inventory/access-domain

Apply organization and membership rules to access requests.

## Use

```ts
import * as ActivityTrail from "@inventory/access-domain/Activity/ActivityTrail.rules"
```

## Boundaries

Use the in-memory ports for tests. The host supplies Better Auth and D1.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Activity/ActivityTrail.rules.ts)
- [Sign-in and roles](../../../docs/auth.md)
