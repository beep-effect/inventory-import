---
type: Decision
title: "typescript/no-implied-eval is a CI law, with app-map's Shapes test exempt"
date: 2026-12-08
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/TypedLint.check.ts#shapesTestRunsPrintedCode
chose: benjamin
asked: dialog
options:
  - "On, that test exempt"
  - "On, test rewritten"
  - "Off"
recommended: "On, that test exempt"
answer: "On, that test exempt"
---

# typescript/no-implied-eval is a CI law, with app-map's Shapes test exempt

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `typescript/no-implied-eval`: 2 warnings, both in `packages/tooling/tool/app-map/test`. It flags `new Function(...)`, a string passed to `setTimeout`, and the like. Example: `packages/tooling/tool/app-map/test/Shapes.test.ts:62`, which runs generated schema source to prove it decodes. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "On, that test exempt"; the agent recommended the same. The rule becomes an error that CI runs, and every site it flags is fixed in the same change. A type-aware rule binds only once CI lints with types; CI lints untyped with `--quiet` today, so that change is scoped with the first of these laws.

## Why

CI fails on eval-like code everywhere, which guards the Worker's code. The one app-map test that must run generated code gets a file override in its package's config.

## Rejected

- **On, test rewritten**: no exemption, but the test would have to prove the generated schema another way, such as writing it to a module and importing it.
- **Off**: eval-like code would stay unguarded.

## Reversing it

A new answered decision sets it off in every config and supersedes this one.
