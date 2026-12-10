---
type: Decision
title: "The option-identity law leaves the vendored components, and its 14 places there leave its ledger"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Exclude vendored, drop the 14"
  - "Sweep them anyway"
  - "Keep the 14 in the ledger"
recommended: "Exclude vendored, drop the 14"
answer: "Exclude vendored, drop the 14"
decides: goals/safe-fixes#8
---

# The option-identity law leaves the vendored components

## Question

14 of the `option-identity` law's 37 ledger places are in the vendored components of
`packages/foundation/ui-system/ui/src/components`
([the fix designs](../../../goals/safe-fixes/history/2026-12-05-fix-designs.md#1-option-identity)). The brief says
no sweep of vendored code, and the goal says this ledger ends empty. Which gives way?

## Answer

Benjamin chose "Exclude vendored, drop the 14"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Exclude vendored, drop the 14.** The law stops reading the vendored components, as
  [`readonly` does](2026-12-05-readonly-leaves-the-vendored-components.md). The sweep fixes the 23 owned places and
  the ledger empties.
- **Sweep them anyway.** All 37 rewritten; the next registry update brings the shape back.
- **Keep the 14 in the ledger.** The law still reads them and the ledger stays at 14.

## Reversing it

A new answered decision that supersedes this one; the law's reach takes the folders back and its ledger is written
again.
