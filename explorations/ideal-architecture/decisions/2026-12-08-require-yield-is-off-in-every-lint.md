---
type: Decision
title: "eslint/require-yield is off in every lint"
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

# eslint/require-yield is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `eslint/require-yield`: 5 warnings in 5 packages; it fires untyped too. It flags a generator with no `yield`. Example: `packages/drivers/d1/test/D1Boundaries.test.ts:328`, `Effect.fnUntraced(function* (path) { return O.isSome(ofFolder(path)) })`. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

`Effect.fn` and `Effect.fnUntraced` take a generator, and the house rule is that effectful functions use them, so a body with no `yield` is the normal shape.

## Rejected

- **On**: the five would become plain functions returning `Effect.succeed`, against the `Effect.fn` standard.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
