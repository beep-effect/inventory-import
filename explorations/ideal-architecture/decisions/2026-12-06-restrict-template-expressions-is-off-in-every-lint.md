---
type: Decision
title: "typescript/restrict-template-expressions is off in every lint"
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

# typescript/restrict-template-expressions is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `typescript/restrict-template-expressions`: 27 warnings in 9 packages (14 in tooling/tool/cli). It flags `${x}` when `x` is not a string or a number. Example: `packages/catalog/web/src/Items/ItemEdit.form.ts:62`, `${held}` for an `Option<A>`'s value. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

Each site prints a value into a message on purpose, and none the audit read can print `[object Object]` with the values that reach it.

## Rejected

- **On**: CI would fail on any non-string in a template, and the 27 sites would gain `String(...)`, which `no-base-to-string` then flags.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
