---
type: Decision
title: "oxc/number-arg-out-of-range is off in every lint"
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

# oxc/number-arg-out-of-range is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `oxc/number-arg-out-of-range`: 1 warning, in tool/cli; it fires untyped too. It flags a numeric argument outside a built-in's range. Example: `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyPin.rules.ts:596`, `value.toFixed(70)`. The rule thinks `toFixed` stops at 20; since ES2018 it takes 0 to 100. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

The code is correct and the rule's limit is out of date.

## Rejected

- **On**: a correct line would be rewritten to avoid `toFixed` above 20.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
