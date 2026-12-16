---
type: Decision
title: "scratch:check is listed as reading the whole tree"
date: 2026-12-06
state: answered
chose: benjamin
asked: chat
decides: goals/check-selection#3
options:
  - "Listed as reading the whole tree"
  - "A named input set"
recommended: "Listed as reading the whole tree"
answer: "Listed as reading the whole tree"
---

# scratch:check is listed as reading the whole tree

## Question

The law that every law task names its inputs found that `scratch:check`, which type-checks the scratchpad's
experiments, names none. Is it listed by name as reading the whole tree, or given a named set of inputs?

## Answer

Benjamin chose "Listed as reading the whole tree"; the agent recommended the same (chat, 2026-12-06).

`scratch:check` is a type-aware program over imports into every workspace and the installed packages, and it walks
the experiments' folders on disk, ignored files included. It stays on every change, beside `configs`, so no skip of
it can be wrong.

## Options

- **Listed as reading the whole tree.**
- **A named input set.** The type-aware set `promises:check` uses, plus `scratchpad/**`. It would run only when code,
  tsconfigs, manifests or `bun.lock` change; an install inside an experiment, which git ignores, would not start it.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one.
