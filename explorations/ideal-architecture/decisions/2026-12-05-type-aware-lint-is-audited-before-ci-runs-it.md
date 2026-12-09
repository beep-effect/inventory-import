---
type: Decision
title: "Type-aware lint is audited rule by rule before CI runs it"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Audit first, then decide"
  - "Make CI type-aware now"
  - "Keep CI as is"
recommended: "Audit first, then decide"
answer: "Audit first, then decide"
---

# Type-aware lint is audited rule by rule before CI runs it

## Question

WebStorm runs oxlint type-aware, with oxlint's default `correctness` rules and their warnings shown. A package's lint
in CI runs untyped with `--quiet`, so a rule can warn in the editor and never in CI
([unbound-method is off](2026-12-05-unbound-method-is-off-in-every-lint.md) was the first such case). How do the
editor and CI line up?

## Answer

I chose to audit first; the agent recommended the same. One run of oxlint, type-aware, with each config's default
rules, over `apps/` and `packages/`, counts the findings for each rule, with one example each. Each rule then comes to
me as its own short question: on, as a law CI runs, or off, in the configs, as `unbound-method` is. CI and the check's
time stay as they are until each answer is in.

The audit runs off DankStation (tbk-worker or hosted CI), one heavy command at a time, while the workstation's
compute hold stands.

## Rejected

- **Make CI type-aware now**: the editor and CI would agree at once, but `bun run check` would be slower and could
  turn `main` red on rules nobody has looked at.
- **Keep CI as is**: nothing to do now, but each editor-only warning raises this question again.

## Reversing it

Answering a rule's question settles that rule only; this decision can be superseded by one that makes CI type-aware
for every default rule at once.
