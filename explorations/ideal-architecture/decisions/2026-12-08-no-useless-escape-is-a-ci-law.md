---
type: Decision
title: "eslint/no-useless-escape is a CI law"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "On"
  - "Off"
recommended: "On"
answer: "On"
---

# eslint/no-useless-escape is a CI law

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `eslint/no-useless-escape`: 6 warnings in tool/cli and cli-help; it fires untyped too. It flags a backslash that escapes nothing. Example: `packages/foundation/primitive/cli-help/src/DiagnosticPath.rules.ts:63`, `\[` inside a character class. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "On"; the agent recommended the same. The rule becomes an error that CI runs, and every site it flags is fixed in the same change. A type-aware rule binds only once CI lints with types; CI lints untyped with `--quiet` today, so that change is scoped with the first of these laws.

## Why

Real, and each fix deletes a backslash, so a regex says only what it means.

## Rejected

- **Off**: the harmless extra backslashes would stay.

## Reversing it

A new answered decision sets it off in every config and supersedes this one.
