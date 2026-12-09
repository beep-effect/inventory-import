---
type: Decision
title: "eslint/no-unused-vars is a CI law"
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

# eslint/no-unused-vars is a CI law

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `eslint/no-unused-vars`: 7 warnings in 5 packages; it fires untyped too. Example: `packages/foundation/modeling/utils/src/thunk.ts:269`, an unused rest parameter named `_`. The question offered it on with names starting `_` allowed. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "On"; the agent recommended the same. The rule becomes an error that CI runs, and every site it flags is fixed in the same change. A type-aware rule binds only once CI lints with types; CI lints untyped with `--quiet` today, so that change is scoped with the first of these laws.

## Why

The other sites are real leftovers, trivial to delete. Names starting with `_` stay allowed, so a deliberate placeholder such as `thunk.ts` passes.

## Rejected

- **Off**: unused names would stay until someone noticed them.

## Reversing it

A new answered decision sets it off in every config and supersedes this one.
