---
type: Decision
title: "typescript/no-duplicate-type-constituents is off in every lint"
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
options:
  - "Off"
  - "On"
recommended: "Off"
answer: "Off"
---

# typescript/no-duplicate-type-constituents is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `typescript/no-duplicate-type-constituents`: 13 warnings in 6 packages. It flags a union naming the same type twice. Example: `packages/catalog/domain/src/Item/TakeBackItems.saga.ts:245`, where `WalkError` lists the errors of two `items.send` steps that are the same type. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

The unions name each step's error on purpose. Two steps sharing one error type is correct, and merging them hides which step can fail.

## Rejected

- **On**: CI would fail on a repeated member, and the 13 unions would be collapsed.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
