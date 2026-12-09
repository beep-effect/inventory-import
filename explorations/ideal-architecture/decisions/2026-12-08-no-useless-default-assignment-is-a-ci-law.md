---
type: Decision
title: "typescript/no-useless-default-assignment is a CI law"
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

# typescript/no-useless-default-assignment is a CI law

## Question

The [type-aware lint audit](../research/2026-12-05-type-aware-lint-audit.md) found `typescript/no-useless-default-assignment`: 9 warnings in tool/cli, tool/agent-record and tool/app-map. It flags a default on a value the types say is never undefined. Example: `packages/tooling/tool/cli/src/commands/Pr/Provenance.schema.ts:587`, `const [root = "", slug = ""] = Str.split("/")(path)`. Is it on, as a law CI runs, or off in every config?

## Answer

I chose "On"; the agent recommended the same. The rule becomes an error that CI runs, and every site it flags is fixed in the same change. A type-aware rule binds only once CI lints with types; CI lints untyped with `--quiet` today, so that change is scoped with the first of these laws.

## Why

These are dead defaults; each fix deletes `= ""`, and the code says only what can happen.

## Rejected

- **Off**: the harmless dead defaults would stay.

## Reversing it

A new answered decision sets it off in every config and supersedes this one.
