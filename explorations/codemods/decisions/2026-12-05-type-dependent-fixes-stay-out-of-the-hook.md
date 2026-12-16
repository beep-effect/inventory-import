---
type: Decision
title: "A safe fix that needs types runs in lint:fix and in sweeps, never in the edit hook"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "lint:fix and sweeps only"
  - "Also in the hook"
  - "Nowhere for now"
recommended: "lint:fix and sweeps only"
answer: "lint:fix and sweeps only"
---

# Type-dependent fixes stay out of the hook

## Question

Some safe fixes need types: whether the receiver of `.length === 0` is an array or a text. ts-morph reads types with
its bundled TypeScript 6.0, not the TypeScript 7 compiler CI judges with
([research 02](../research/02-engines-and-costs.md#ts-morph)). Where may a safe fix that needs types run unasked?

## Answer

Benjamin chose "lint:fix and sweeps only"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **lint:fix and sweeps only.** Never in the hook: a type program costs seconds and hundreds of MiB on every edit.
  An agent meets these refusals once and runs `lint:fix`.
- **Also in the hook.** Under a time budget still to be measured; every edit is slower and the types may disagree
  with CI's.
- **Nowhere for now.** Only syntax fixes until a faster engine; repairs needing types stay hand work.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one, with the hook's measured time beside it.
