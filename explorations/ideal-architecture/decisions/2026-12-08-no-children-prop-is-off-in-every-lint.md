---
type: Decision
title: "react/no-children-prop is off in every lint"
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

# react/no-children-prop is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `react/no-children-prop`: 6 warnings in catalog/web and ui-system/form; it fires untyped too. It flags `children` passed as a prop. All six are `React.createElement` calls in tests. Example: `packages/catalog/web/test/Result/ResultTable.test.ts:52`. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

React supports `children` as a `createElement` prop, and all six are tests that build elements without JSX.

## Rejected

- **On**: the six tests would pass children as the third argument instead.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
