---
type: Decision
title: "eslint/no-control-regex is off in every lint"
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

# eslint/no-control-regex is off in every lint

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `eslint/no-control-regex`: 6 warnings in tool/cli, catalog/web and ontology; it fires untyped too. It flags control characters in a regex. Example: `packages/catalog/web/src/Reading/Csv.rules.ts:88`, `/[^\x00-\x7f]/`, which finds cells with non-ASCII text in an imported file. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "Off"; the agent recommended the same. The rule is set off in every oxlint config: the root `.oxlintrc.json`, `.oxlintrc.web.jsonc` and each package config that does not extend them, as `typescript/unbound-method` is ([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md)).

## Why

Every site means to match control or non-ASCII characters (file reading, terminal output). The rule guards against a typo none of them has.

## Rejected

- **On**: the six would be rewritten, with Unicode property escapes for example, for no change in behaviour.

## Reversing it

A new answered decision turns it on, fixes its sites and supersedes this one.
