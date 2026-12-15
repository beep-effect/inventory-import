# @beep/identity

Give package declarations stable, package-qualified names.

## Use

```ts
import * as Identity from "@beep/identity/Identity"

const $I = Identity.make("@example/invoices")
const invoiceId = $I.id("Invoice")
```

A package creates its composer with `Identity.make` in `src/internal/identity.ts`.
The composer supplies `id` for a declaration key, `annotate` for a schema, and
`named` for an annotation record. Use `$I.requestContext("Actor", "CurrentActor")` for the persisted
segment and class name of a request context. Each key starts with the package name.

## Boundaries

Create one composer per package and reuse it for declarations in that package.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Identity.ts)
- [Identity standard and all four verbs](../../../../docs/standards/identity.md)
