# @beep/better-auth

Mount Better Auth and look up a typed session from an Effect service.

## Use

```ts
import * as BetterAuth from "@beep/better-auth/BetterAuth"
```

## Boundaries

The host supplies authentication options. Organization permissions belong to the access domain.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/BetterAuth.service.ts)
- [Sign-in and roles](../../../docs/auth.md)
