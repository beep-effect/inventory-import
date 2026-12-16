---
type: Decision
title: "unicorn/no-thenable is off in every lint"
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

# unicorn/no-thenable is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `unicorn/no-thenable`: 10 warnings in catalog/domain and catalog/web; it fires untyped too. It flags an object or schema with a field named `then`, which `await` would treat as a promise. Example: `packages/catalog/domain/src/Import/Rematch.rules.ts:396`, a struct with `then: RowDecision, now: RowDecision`. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

`then` is a data field there, and renaming it changes the encoded form. None of these objects is awaited.

## Rejected

- **On**: the 10 fields would be renamed, which changes the shape those schemas store or send.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
