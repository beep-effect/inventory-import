---
type: Decision
title: "A fix is safe and applied unasked, or a reviewed codemod run only as a sweep"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Two tiers: safe and reviewed"
  - "Safe fixes only"
  - "Anything the type-check accepts"
recommended: "Two tiers: safe and reviewed"
answer: "Two tiers: safe and reviewed"
---

# A fix is safe, or it is a reviewed codemod

## Question

What may a command write to code without anyone reading the result? The answer is what "deterministic" means for
every fix in this packet.

## Answer

Benjamin chose "Two tiers: safe and reviewed"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Two tiers: safe and reviewed.** A safe fix keeps behaviour, is decided from syntax or types alone, and changes
  nothing when run a second time; it is applied without asking. A rewrite that could change behaviour or needs a
  choice (an emptiness test that may belong in a schema, a `try` turned into `Effect.try`) is a reviewed codemod: it
  runs only as a sweep pull request that someone reads
  ([one sweep at a time](../../../docs/standards/sweeps.md)).
- **Safe fixes only.** Nothing needing judgement is ever written by a command; most ledgers stay hand work.
- **Anything the type-check accepts.** A codemod writes its best guess and the type-check and tests judge it. A wrong
  guess that still type-checks reaches a pull request unmarked.

Recommended: the first. It lets the common rewrites happen unseen while keeping every rewrite that could change what
the code does in front of a reader.

## Reversing it

A new answered decision that supersedes this one. A fix already classed safe would be classed again under the new
rule.
