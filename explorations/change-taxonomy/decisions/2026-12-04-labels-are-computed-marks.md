---
type: Decision
title: "Pull request labels are computed by CI; people write only workflow labels"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Computed marks; people write workflow labels only"
  - "People label type and area by hand"
  - "No classification labels; check output only"
recommended: "Computed marks; people write workflow labels only"
answer: "Computed marks; people write workflow labels only"
---

# Pull request labels are computed by CI

## Question

No label today says what a pull request changed: nine GitHub defaults go unused and five are workflow state (`hold`,
`queue-when-green`, ...). What should labels carry?

## Answer

Benjamin chose "Computed marks; people write workflow labels only"; the agent recommended the same (dialog, 2026-12-04).

## Options

- **Computed marks; people write workflow labels only.** A `bun run beep pr marks` command derives `area:` (contexts
  touched), `blast:` (leaf, package, contract, root on the Turborepo graph), `lane:` and `skipped:` (what ran and what
  was left out, with the reason) and proven negatives (`no-migration`, `no-schema`) from the diff, publishes them as a
  SHA-bound check output that gates read, and mirrors them as labels for people and queries.
- **People label type and area by hand.** Familiar; agents will mislabel, and nothing checks them.
- **No classification labels; check output only.** The machine record stays in check runs; GitHub search cannot see it.

Recommended: the first. Labels become the change ontology's instance data at no cost to the author, and gates never
read a label, only the check output bound to the head commit ([research 02](../research/02-pull-request-taxonomy-ideation.md#1-labels-are-computed-marks)).

## Reversing it

A new answered decision that supersedes this one, before any goal builds on it.
