# @inventory/access-contract

Describe session, people and audit requests shared with the browser.

## Use

```ts
import * as Access from "@inventory/access-contract/Access.contract"
```

## Boundaries

Transport shapes live here. The access domain decides permissions.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Access.contract.ts)
- [Sign-in and roles](../../../docs/auth.md)
