---
type: Goal
title: doc-link-sweep
description: Eliminate missing companion links and have two readers check every block the sweep changes.
status: active
from: explorations/jsdoc-interconnections
carriedFrom: goals/doc-link-law
---

# doc-link-sweep

Opened by [graduation](../../explorations/jsdoc-interconnections/decisions/2026-12-15-graduate-jsdoc-interconnections.md).
See the [brief](../../explorations/jsdoc-interconnections/BRIEF.md), [account trial](../../explorations/jsdoc-interconnections/research/01-links-today.md) and [plan](PLAN.md).

## Objective

Repair each package under the regression gate. Two independent readers check every block the sweep changes. Retire the
transition once the entire inventory is clean.

## Non-goals

No runtime changes, model calls in CI, new block requirements for exempt exports or edits to vendored files.

## Constraints

Wait for the law. Start each batch from a checked commit. After the table-schema pilot, use [eleven grouped pull requests](../../explorations/jsdoc-interconnections/decisions/2026-12-22-group-the-remaining-link-repairs.md) across four lanes and five waves. Keep fixer ownership disjoint and escalate after three unresolved rounds.

## Acceptance

- [x] Run `bun run test` for missing verdicts, no-change decisions, interrupted work, changed targets, newly added files and an unchanged rerun with no work.
- [x] Run the planned full-inventory mode of `bun run beep docs loop @inventory/access-domain`. Record timings, corrections, disagreements, checks and independent verdicts for every item. Escalate open findings after three rounds.
- [ ] Reconcile `bun run beep docs link-inventory` at the final revision: no missing direction in any package. Reconcile every block the sweep changed against both readers’ receipts. Require no omitted changed block and no unresolved finding. Record each merged PR and its checks in history. ([Benjamin narrowed this from every block](../../explorations/jsdoc-interconnections/decisions/2026-12-22-fix-the-missing-links-and-read-only-the-edits.md) on 2026-12-22.)
- [ ] Remove the comparison and run `bun run beep laws doc-links` and `bun run check` at absolute zero. Prove a fresh missing direction fails without a merge base.

## Decisions

- [what the sweep still reads](../../explorations/jsdoc-interconnections/decisions/2026-12-22-fix-the-missing-links-and-read-only-the-edits.md)
- [scope](../../explorations/jsdoc-interconnections/decisions/2026-12-15-scope.md)
- [review proof](../../explorations/jsdoc-interconnections/decisions/2026-12-15-review-proof.md)
- [rollout](../../explorations/jsdoc-interconnections/decisions/2026-12-15-rollout.md)
- [required relationships](../../explorations/jsdoc-interconnections/decisions/2026-12-15-required-relationships.md)
