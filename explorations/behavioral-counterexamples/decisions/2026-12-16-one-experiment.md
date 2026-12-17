---
type: Decision
title: "Run one workflow experiment on demand"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "One on-demand workflow experiment. Have an agent propose rules, let code search and shrink examples, and keep the method, small replays and measured costs. Defer shared tooling and CI gates."
  - "Start with a written review procedure and hand-built examples. Measure what an agent finds before building a generator."
  - "Build a reusable search tool now. Require a second domain to show the interface works beyond workflow before adopting it."
recommended: "One on-demand workflow experiment. Have an agent propose rules, let code search and shrink examples, and keep the method, small replays and measured costs. Defer shared tooling and CI gates."
answer: "One on-demand workflow experiment. Have an agent propose rules, let code search and shrink examples, and keep the method, small replays and measured costs. Defer shared tooling and CI gates."
---

# Run one workflow experiment on demand

## Question

How much should the first trial build?

## Answer

Run one workflow experiment on demand. An agent proposes rules. Code searches for examples,
shrinks them and replays them. Keep the method, small replays and measured costs.

## Rationale

Hand-built cases leave the search itself untested. A shared tool would commit to an interface
before we know which parts of the search earn their cost. The [earlier trial](../../verification-ladder/decisions/2026-12-10-the-replay-ends-and-bombadil-stays-on-demand.md)
kept its useful tests and retired 37,000 lines of replay data.

## How to reverse

Revisit automation after measuring the search and replay costs. A second domain can then
test whether the same approach fits before anyone proposes a shared tool or a required check.
