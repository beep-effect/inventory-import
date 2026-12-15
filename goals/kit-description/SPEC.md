---
type: Goal
title: "kit-description"
description: "One checked ComponentDescription schema (tokens, words, states, accessibility) drawn by the React screen kit first, starting with StatusPill and covering every kit component after ui-sdk-migration."
status: active
from: explorations/builder-runtime
---

# `kit-description`

Seeded from the [builder-runtime brief](../../explorations/builder-runtime/BRIEF.md) after
[`app-sandbox`](../app-sandbox/SPEC.md) and [`ui-sdk-migration`](../ui-sdk-migration/SPEC.md), under
[the Wave 4 seed decision](../../decisions/2026-12-15-seed-and-launch-kit-description.md).

## Objective

Define one checked `ComponentDescription` schema covering design tokens, localized words, component states, and accessibility semantics, prove it on `StatusPill` with the React renderer drawing from the description, and extend React rendering over the description across every remaining `@inventory/ui` kit component as `ui-sdk-migration` left them.

## Non-goals

- Building the `effect/ui` renderer while Effect's `effect/ui` modules remain experimental ([the React-first decision](../../explorations/builder-runtime/decisions/2026-12-09-the-description-and-react-first-and-effect-ui-when-stable.md)).
- Migrating `apps/taxonomy` or `apps/docs`, which continue using `effect/ui` directly.
- Adding application-specific domain state or builder editor chrome outside the shared kit description contract.

## Constraints

- Define `ComponentDescription` and its supporting schemas schema-first before wiring component renderers or helpers ([schema-first](../../docs/standards/schema-first.md), [effect-imports](../../docs/standards/effect-imports.md)).
- Keep the two-renderer split strictly intact: components exist once as data (tokens, words, states, accessibility) and React renders them without coupling descriptions to React DOM nodes ([one kit, two renderers](../../explorations/builder-runtime/decisions/2026-12-08-one-kit-two-renderers.md)).
- Draw `StatusPill` tokens and words from [Theme.data.ts](../../packages/foundation/ui-system/ui/src/Theme.data.ts), [theme.css](../../packages/foundation/ui-system/ui/src/theme.css), [ReviewWords.data.ts](../../packages/review/src/Region/ReviewWords.data.ts), and [ImportWords.data.ts](../../packages/catalog/web/src/Import/ImportWords.data.ts).
- Hold edits inside `@inventory/ui` until `goals/doc-migration` merges its `@inventory/ui` documentation pull request so branches stay disjoint.

## Acceptance

- [ ] `ComponentDescription` Effect Schema (tokens, words, states, accessibility) and schema validation/conformance tests pass type-check and unit tests.
- [ ] Proving slice: [StatusPill](../../packages/foundation/ui-system/ui/src/StatusPill.component.tsx) is defined via `ComponentDescription` using [Theme.data.ts](../../packages/foundation/ui-system/ui/src/Theme.data.ts), [theme.css](../../packages/foundation/ui-system/ui/src/theme.css), [ReviewWords.data.ts](../../packages/review/src/Region/ReviewWords.data.ts), and [ImportWords.data.ts](../../packages/catalog/web/src/Import/ImportWords.data.ts), and rendered by the React renderer with parity tests.
- [ ] Every remaining `@inventory/ui` kit component as left by [`ui-sdk-migration`](../ui-sdk-migration/SPEC.md) is described through `ComponentDescription` and drawn by React with accessibility and test parity preserved.
- [ ] All checks pass in CI with the closing pull request merged and `bun run beep goals done kit-description` printing `goals/kit-description: complete`.

## Decisions

- [One kit, two renderers](../../explorations/builder-runtime/decisions/2026-12-08-one-kit-two-renderers.md)
- [The description and React first, and effect/ui when stable](../../explorations/builder-runtime/decisions/2026-12-09-the-description-and-react-first-and-effect-ui-when-stable.md)
- [Seed and launch goals/kit-description](../../decisions/2026-12-15-seed-and-launch-kit-description.md)
