---
type: Decision
title: "typescript/no-redundant-type-constituents is off in every lint"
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

# typescript/no-redundant-type-constituents is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `typescript/no-redundant-type-constituents`: 27 warnings in 7 packages. It flags a union member another member already covers (`never`, or a literal beside `string`). Example: `packages/infra/src/Stage.schema.ts:206`, where `StageName.Encoded` collapses to plain `string`. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

Most sites are error unions written one step per line, which lose nothing. The one real smell, `Stage.schema.ts`, can be fixed on its own.

## Rejected

- **On**: CI would fail on redundant members, and the error unions would be rewritten.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
