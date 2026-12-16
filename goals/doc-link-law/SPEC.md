---
type: Goal
title: doc-link-law
description: Use the same companion diagnostics in local lint and CI and prevent new gaps.
status: active
from: explorations/jsdoc-interconnections
carriedFrom: goals/doc-link-inventory
---

# doc-link-law

Opened by [graduation](../../explorations/jsdoc-interconnections/decisions/2026-12-15-graduate-jsdoc-interconnections.md).
See the [brief](../../explorations/jsdoc-interconnections/BRIEF.md), [account trial](../../explorations/jsdoc-interconnections/research/01-links-today.md) and [plan](PLAN.md).

## Objective

Compare expected pairs with resolved, purpose-bearing see tags. Give an actionable diagnostic at the source and preserve the existing strict link checks.

## Non-goals

No quota, prose scoring, separate editor plugin or sweep.

## Constraints

Wait for the inventory. Keep inline references useful in prose. Only the required tag satisfies a companion direction. Never use file offsets or total counts to grant allowances.

## Acceptance

- [x] Run `bun run test` for absent, wrong, duplicate, self, inline-only, fenced, missing-purpose and valid reciprocal links. Verify location, direction and qualified target.
- [x] Run `bun run check:changed` and `bun run beep laws doc-links` on the same fixtures. Require parity for equal evidence, explicit deferral for partial evidence and invalidation after a target-only change.
- [x] Run `bun run test` for a new gap offset by another repair, renamed records, unavailable bases and unchanged historical debt. Require only the last case to pass.
- [ ] Run `bun run beep docs check` after updating DOC-9 and the documentation skill. Check both destinations on the generated HTML and Markdown pages, the JSON-LD graph and an internal editor hover. Record the destinations.

## Decisions

- [link form](../../explorations/jsdoc-interconnections/decisions/2026-12-15-link-form.md)
- [first family](../../explorations/jsdoc-interconnections/decisions/2026-12-15-first-family.md)
- [shared check](../../explorations/jsdoc-interconnections/decisions/2026-12-15-shared-check.md)
- [rollout](../../explorations/jsdoc-interconnections/decisions/2026-12-15-rollout.md)
