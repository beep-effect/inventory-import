---
type: Decision
title: "unicorn/no-useless-spread is off in every lint"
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

# unicorn/no-useless-spread is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `unicorn/no-useless-spread`: 2 warnings in review and tool/app-map; it fires untyped too. It flags an iterable spread into an array that is only iterated. Example: `packages/tooling/tool/app-map/src/Scrub.task.ts:65`, `for (const key of [...url.searchParams.keys()]) url.searchParams.set(key, hidden)`. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

The copy is needed: without it the loop would iterate the params while it changes them.

## Rejected

- **On**: the two sites would be rewritten to make the copy explicit.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
