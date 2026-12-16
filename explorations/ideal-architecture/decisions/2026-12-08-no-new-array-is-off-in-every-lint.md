---
type: Decision
title: "unicorn/no-new-array is off in every lint"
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

# unicorn/no-new-array is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `unicorn/no-new-array`: 1 warning, in apps/model; it fires untyped too. It flags `new Array(n)`, which makes a sparse array. Example: `apps/model/test/RehearsalEnvelope.test.ts:147`, `new Array(1)` among the awkward values the snapshot encoder must refuse. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

The sparse array is a deliberate test input; `Array.from({ length: 1 })` is not sparse and would test something else.

## Rejected

- **On**: the test would build the sparse array another way, such as `[,]`.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
