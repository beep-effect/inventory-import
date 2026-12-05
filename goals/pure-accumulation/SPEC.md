---
type: Goal
title: Pure accumulation over a traversal
description: Inventory and migrate empty-seeded result builders and record the preference as a repository trait.
from: explorations/traits
status: active
---

# Pure accumulation over a traversal

## Objective

Benjamin requested this packet on 2026-12-04 for the repository-wide migration and its trait in a single pull request. The [plan](PLAN.md) records the scope he chose in dialog.

## Non-goals

Redesigning callback recorders, caches, queues and lifecycle state is outside this migration.

## Constraints

With the [approved reserved component name change](../../explorations/traits/decisions/2026-12-05-openapi-component-keys.md), preserve order, duplicate handling, equality, short-circuiting, typed failures, single consumption, complexity and public representations. Verify combinators against the local Effect reference and the repository pin.

## Acceptance

- [ ] The inventory identifies owned traversal results, records stateful candidates and explains exclusions. A final search reconciles each site.
- [x] A separate reviewer for each of the 21 requested Effect modules records applicable APIs, semantics and fit against the inventory.
- [ ] Every accepted builder has a behavior-preserving pure implementation and verification.
- [x] The migration notes inform a five-field trait approved in dialog and listed in the traits standard.
- [ ] One mergeable pull request contains the inventory, implementations, research, trait and verification evidence.

## Decisions

Follow the [trait approval decision](../../explorations/traits/decisions/2026-12-03-a-trait-is-saved-by-dialog.md).

Benjamin selected [traversal results](../../explorations/traits/decisions/2026-12-04-purity-scope.md) and [included effectful traversals](../../explorations/traits/decisions/2026-12-04-effectful-traversal.md).

The [approved trait](../../explorations/traits/decisions/2026-12-05-derive-traversal-results.md) records the wording selected during migration.
