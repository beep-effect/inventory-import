---
type: Decision
title: "eslint/no-loss-of-precision is a CI law"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "On"
  - "Off"
recommended: "On"
answer: "On"
---

# eslint/no-loss-of-precision is a CI law

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `eslint/no-loss-of-precision`: 1 warning, in catalog/domain; it fires untyped too. It flags a number literal JavaScript cannot hold exactly. Example: `packages/catalog/domain/test/SheetLayout.test.ts:61`, `numberText(123456789012345678)`, a test of how a too-long number prints. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "On"; the agent recommended the same. The rule becomes an error that CI runs, and every site it flags is fixed in the same change. A type-aware rule binds only once CI lints with types; CI lints untyped with `--quiet` today, so that change is scoped with the first of these laws.

## Why

Worth keeping where money rules turn on digits. The one test writes `Number("123456789012345678")`, so the loss is stated, not hidden.

## Rejected

- **Off**: a literal that silently loses digits could appear anywhere.

## Reversing it

A new answered decision sets it off in every config and supersedes this one.
