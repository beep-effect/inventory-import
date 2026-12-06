---
type: Decision
title: "The readonly law leaves the vendored components, and its ledger goes"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Exclude kit, drop the ledger"
  - "Sweep them with the codemod"
  - "Keep the ledger as it is"
recommended: "Exclude kit, drop the ledger"
answer: "Exclude kit, drop the ledger"
---

# The readonly law leaves the vendored components

## Question

The `readonly` law's ledger holds 1,129 places, every one in the vendored components of
`packages/foundation/ui-system/ui`, files a registry wrote; the `silenced` and `throw` laws leave those files alone
([research 01](../research/01-law-census.md#2-the-shortlist)). What happens to those places?

## Answer

Benjamin chose "Exclude kit, drop the ledger"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Exclude kit, drop the ledger.** The vendored components leave the law's reach and the ledger is deleted. A
  registry update stays a plain diff. The `readonly` fix serves owned code.
- **Sweep them with the codemod.** The ledger empties, and every later registry update conflicts with the change.
- **Keep the ledger as it is.** Only owned code is fixed; the 1,129 stay listed.

Recommended: the first.

## What it changes

The law's reach in `docs/laws.md` and its check, in the goal that builds the `readonly` fix.

## Reversing it

A new answered decision that supersedes this one; the law's reach takes the vendored folders back and its ledger is
written again from what it finds.
