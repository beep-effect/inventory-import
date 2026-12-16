---
type: Decision
title: "The first goal is the one edit hook and the syntax fixes; type fixes are the second"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "One hook, syntax fixes"
  - "Type fixes first"
  - "Both in one goal"
recommended: "One hook, syntax fixes"
answer: "One hook, syntax fixes"
---

# The first goal is one hook and the syntax fixes

## Question

The census classed 89 laws: 24 can have a safe repair, 15 from syntax and 9 needing types, and 8 of the 24 have one
already ([research 01](../research/01-law-census.md#1-totals)). Which slice is the first goal?

## Answer

Benjamin chose "One hook, syntax fixes"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **One hook, syntax fixes.** The folded edit hook and the shared applier, carrying the three import repairs that
  exist and the hook never runs (`imports`, `sort-imports`, `type-imports`), and new syntax fixes: `option-identity`
  (37 places), `test-bodies` (64), `props-types`, the `None` shapes of `test-asserts`, the Info of `reporting`, the
  spelling of `hazards` and the comment form of `module-headers`. Each new fix also empties its ledger by one sweep.
  The fixes that need types are the second goal.
- **Type fixes first.** `fn-return`, `schema-types`, `service-shape` and `dual` in `lint:fix`: the lines agents
  write by hand most (72 repair commits name `dual`). It needs the design of a type program first, and the hook stays
  five processes.
- **Both in one goal.** About twenty fixes on two engines in one goal.

Recommended: the first. It builds the applier and the one-parse runner every later fix uses, and its fixes are the
ones an agent stops meeting at all.

## Reversing it

A new answered decision that supersedes this one, before the goal is seeded.
