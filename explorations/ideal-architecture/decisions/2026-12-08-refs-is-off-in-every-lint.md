---
type: Decision
title: "react/refs is off in every lint"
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

# react/refs is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `react/refs`: 1 warning, in catalog/web; it fires untyped too. It flags a ref read during render. Example: `packages/catalog/web/src/Review/ReviewBody.component.tsx:397`, where the ref is read inside the `commit` click handler passed as `onImport`. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

The read happens in a click handler, which is allowed. The rule misreads the handler passed through `RegionMode.Standalone`, and the line cannot be silenced.

## Rejected

- **On**: the component would be restructured so the rule can see the read is in a handler.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
