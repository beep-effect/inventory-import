---
type: Decision
title: "typescript/no-base-to-string is a CI law"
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

# typescript/no-base-to-string is a CI law

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `typescript/no-base-to-string`: 10 warnings in 7 packages. It flags `String(x)` or `${x}` on an object without its own `toString`, which prints `[object Object]`. Example: `packages/ontology/test/ReasonMachine.test.ts:573`, `String(launchRefused)` of an error, so the test pins the stop reason to `"[object Object]"`, a real defect. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "On"; the agent recommended the same. The rule becomes an error that CI runs, and every site it flags is fixed in the same change. A type-aware rule binds only once CI lints with types; CI lints untyped with `--quiet` today, so that change is scoped with the first of these laws.

## Why

It found a real defect, and the 10 sites are cheap to fix. A message a person reads cannot silently become `[object Object]`.

## Rejected

- **Off**: the ReasonMachine test would keep pinning `"[object Object]"` unless fixed on its own.

## Reversing it

A new answered decision sets it off in every config and supersedes this one.
