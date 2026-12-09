---
type: Decision
title: "A safe syntax fix is written on the laws' own harness, beside the code that finds its places"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The laws' own harness"
  - "oxlint JS plugin rules"
  - "ast-grep YAML rules"
recommended: "The laws' own harness"
answer: "The laws' own harness"
---

# A safe syntax fix is written on the laws' own harness

## Question

Every repair that exists is an `oxc-parser` walk that collects span edits and splices them into the text
([research 02](../research/02-engines-and-costs.md#1-what-exists)). On which engine are the new safe syntax fixes
written?

## Answer

Benjamin chose "The laws' own harness"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **The laws' own harness.** Each law gains a `fix` beside the code that finds its places, all edits go through one
  shared applier, and oxfmt runs once after. It keeps the ledgers and the named exceptions, runs in one process in
  the hook and adds no dependency. It gives no feedback in an editor. A later move to oxlint would be a port of the
  span edits.
- **oxlint JS plugin rules.** One parse for all rules, editor feedback and `--fix`. The plugins are alpha at the
  pinned 1.95.0, cannot read types, and cannot hold the ledgers 46 laws compare with `main`, so each would need a
  wrapper as `deprecated-apis` has.
- **ast-grep YAML rules.** Short for pattern rewrites; a new dependency and a second rule language, with no types and
  no ledgers.

Recommended: the first, on [research 02's comparison](../research/02-engines-and-costs.md#comparison).

## Reversing it

A new answered decision that supersedes this one. The fixes are span edits, so they port to another engine's fixer.
