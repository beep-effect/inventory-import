---
type: Decision
title: "typescript/no-meaningless-void-operator is off in every lint"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Off"
  - "On"
recommended: "Off"
answer: "Off"
---

# typescript/no-meaningless-void-operator is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `typescript/no-meaningless-void-operator`: 4 warnings in 4 packages. It flags `void x` where `x` is not a promise. Example: `packages/foundation/typing/unsafe-assert/src/unsafeAssert.ts:22`, `void reason` marking a parameter as read on purpose. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

`void x` is the deliberate "mark as read" idiom. Removing it makes `no-unused-vars`, which is on, fire instead.

## Rejected

- **On**: the four parameters would be renamed to start with `_`.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
