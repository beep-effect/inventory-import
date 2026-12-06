---
type: Goal
title: Schema-owned operations and presets
description: Move pure data operations and canonical presets onto their owning schema and enforce the ownership rule across repository code.
from: explorations/ideal-architecture
status: done
---

# Schema-owned operations and presets

## Objective

Benjamin requested this goal on 2026-12-05. Application code should express the work it performs. A named schema supplies its own decoding, encoding, guards, equality, equivalence, matchers and canonical values under the operation or value name. Add members that have a use. Follow the [plan](PLAN.md) and [inventory](INVENTORY.md).

## Non-goals

Product behavior changes, production releases and merging the requested pull request are outside this delivery.

## Constraints

Preserve wire formats, failure channels, parse options, assertion narrowing, constructor defaults, initialization order and freshness of mutable values. Keep the field default and an explicitly empty preset distinct when they mean different things. Publish the packet, migration, prevention and guidance together in one pull request.

## Acceptance

- [x] The inventory accounts for tracked code, reconciles candidates by owner and records concrete tells and counterexamples.
- [x] Consumers use the schema's used operations and presets. The final census reconciles every retained candidate with the agreed rule.
- [x] Tests exercise the deterministic law through the repository check and the idiomatic Effect hook through its edit entry point, with violations and quiet controls.
- [x] Schema-first, Effect-first and crispen guidance agree with the standard, and the new approved trait covers judgment the law cannot make.
- [x] Relevant behavioral tests, publication checks and the exact pull request head establish merge readiness.

## Decisions

The [architecture exploration](../../explorations/ideal-architecture/README.md) owns repository-wide decisions. The [traits exploration](../../explorations/traits/README.md) owns trait approval.

Benjamin chose [named wire views on the schema](../../explorations/ideal-architecture/decisions/2026-12-05-schema-owned-wire-views.md) for representations such as JSON.

The [callable literal-kit guard](../../explorations/ideal-architecture/decisions/2026-12-05-literal-kit-callable-is.md) preserves its per-literal predicates.

The [law scope](../../explorations/ideal-architecture/decisions/2026-12-05-schema-operation-law-scope.md) covers owned code and tests.

Benjamin approved the [schema view and preset trait](../../explorations/traits/decisions/2026-12-05-schema-owns-its-views-and-presets.md).

The [shared arbitrary JSON view](../../explorations/ideal-architecture/decisions/2026-12-05-one-shared-unknown-json-view.md) serves consumers that need valid JSON before choosing a domain schema.

[Test-only generators stay in tests](../../explorations/ideal-architecture/decisions/2026-12-05-test-generators-stay-in-tests.md).

The [collection decision](../../explorations/ideal-architecture/decisions/2026-12-05-collection-is-the-ordinary-sequence-view.md) gives the ordinary sequence and its JSON representation consistent names.

[Preserve exact proof controls](../../explorations/ideal-architecture/decisions/2026-12-05-preserve-exact-prover-controls.md) when a patch tests a particular source expression.

[Name pure error translations for the failing operation](../../explorations/ideal-architecture/decisions/2026-12-05-schema-owned-error-translations.md).

[The goal closes once main is green with its code in it](../../explorations/ideal-architecture/decisions/2026-12-05-schema-owned-operations-closes-once-main-is-green.md): #1365 merged by bypass, so the last acceptance box is ticked against main's green run 47604922766 on `bda63a045`.
