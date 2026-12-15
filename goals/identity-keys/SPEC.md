---
type: Goal
title: Compose every owned service key
description: Enforce package identity across service declarations while preserving request context keys in flight and at rest.
status: active
from: explorations/identity
carriedFrom: goals/identity
---

# Compose every owned service key

## Objective

On 2026-12-15 Benjamin pointed to [CurrentActor in catalog](../../packages/catalog/domain/src/Actor/Actor.context.ts)
and asked for the same repository-wide enforcement as schema annotations, including service tags, and an
evaluation of the old template syntax. The [opening decision](../../explorations/identity/decisions/2026-12-15-compose-request-context-keys.md)
replaces the literal exception. The [identity law](../../docs/standards/identity.md) already requires
`$I.id("Clock")` for ordinary services. Verify what it actually catches and close the gaps in that law.

Both catalog and [usage](../../packages/usage/domain/src/Actor/Actor.context.ts) should read:

```ts
export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  $I.requestContext("Actor", "CurrentActor"),
  Actor
) {}
```

Each package supplies its own composer. The resulting keys must remain exactly
`@inventory/catalog-domain/Actor/CurrentActor` and `@inventory/usage-domain/Actor/CurrentActor`.
A shorter key would break lookup of previously captured context.

## Non-goals

No rename of a stored key, compatibility patch, wrapper around Effect constructors or new template syntax.
Leave wire discriminators such as `_tag`, block names, external provider lookups, spans and configuration keys alone.
Keep the existing test exception.

## Constraints

- Use the canonical package composer. Keep ordinary IDs flat. Reserve the explicit stable segment for
  request contexts. Require literal, valid names and exact inferred output types. Match the class name and
  check uniqueness by emitted key. A file move must leave the key unchanged.
- Cover every owned workspace's source, including tooling. Classify by resolved API and ownership.
  A spelling match alone cannot distinguish a service declaration from a foreign lookup.
- Ship the law change with both migrations. Repair only when equality of old and new keys is provable.
  Report ambiguous sites with path, line and remedy. Never infer a persisted segment from a filename.

## Acceptance

- [ ] Compare `bun run beep laws identity --census` with an independent source inventory. Record counts by
  workspace, API and form, every discrepancy and its resolution, and excluded sites with reasons in plan history.
- [ ] In `packages/foundation/modeling/identity`, `bun run check` and `bun run test` prove literal output,
  refusal of malformed, widened, interpolated or union inputs, and unchanged ordinary ID behavior.
- [ ] In `packages/tooling/tool/cli`, `bun run test:second -- Identity` proves valid and invalid direct and curried
  calls, classes, constants, aliases, equivalent factories, misplaced composer calls, wrong packages, duplicate
  keys and unrelated lookalikes. Cover both middleware families, references and request contexts. Verify
  safe repairs preserve bytes and a second pass makes no changes.
- [ ] In each of `packages/catalog/domain` and `packages/usage/domain`, `bun run test` asserts the actual
  declaration key against its historical literal and restores old captured context with the new declaration.
  Exercise command metadata, live attachments and scheduled payloads with synthetic fixtures.
- [ ] `bun run beep laws identity` and `bun run check` pass after migration. Prove a raw key fails the
  normal check path. Update the standard, package guide, generator examples and diagnostics together.
  `bun run beep docs check` passes.

## Decisions

- [Compose persisted keys](../../explorations/identity/decisions/2026-12-15-compose-request-context-keys.md)
- [Keep ordinary service IDs flat](../../explorations/identity/decisions/2026-12-15-ordinary-service-keys.md)
- [Retain id and the compiler proof](../../explorations/identity/decisions/2026-12-15-keep-id-over-template-tags.md)
- [Match schema coverage](../../explorations/identity/decisions/2026-12-15-service-key-coverage.md)
