---
type: Goal
title: doc-link-inventory
description: Identify schema companions and account for every first-party module and JSDoc block.
status: active
from: explorations/jsdoc-interconnections
---

# doc-link-inventory

Opened by [graduation](../../explorations/jsdoc-interconnections/decisions/2026-12-15-graduate-jsdoc-interconnections.md).
See the [brief](../../explorations/jsdoc-interconnections/BRIEF.md), [account trial](../../explorations/jsdoc-interconnections/research/01-links-today.md) and [plan](PLAN.md).

## Objective

Produce a deterministic inventory of expected directed links, actual destinations and missing directions. Reconcile every file and reviewable block with its owner.

## Non-goals

No enforcement, source rewrites, model calls or publication of private modules.

## Constraints

Resolve declarations with the TypeScript checker before inspecting tags. Preserve the shared schema record. Keep uncertain classifications visible. Never import the code being read.

## Acceptance

- [ ] Run `bun run test` with fixtures for schema classes and constants, Encoded interfaces and aliases, unrelated namespaces, missing members and multiple owners. Check exact IDs with no links and with a wrong destination.
- [ ] Run `bun run test` with renamed imports, barrels, nested namespaces, colliding names and incomplete compiler inputs. Require one canonical pair per owner or an explicit diagnostic.
- [ ] Run the planned `bun run beep docs link-inventory` twice on one revision. Compare sorted outputs and reconcile paths with Git. Account for headers, overloads, private blocks, tests, configs, declarations, exemptions and exclusions. Fail unassigned, duplicate or unreadable inputs.
- [ ] Run `bun run beep docs link-inventory --package packages/access/domain` and the workspace command. Record per-owner totals, both account pairs, missing directions, unknowns and candidate families in goal history. Verify the source diff stays empty.

## Decisions

- [required relationships](../../explorations/jsdoc-interconnections/decisions/2026-12-15-required-relationships.md)
- [first family](../../explorations/jsdoc-interconnections/decisions/2026-12-15-first-family.md)
- [scope](../../explorations/jsdoc-interconnections/decisions/2026-12-15-scope.md)
