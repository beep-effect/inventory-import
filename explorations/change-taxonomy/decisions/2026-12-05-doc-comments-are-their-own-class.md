---
type: Decision
title: "A doc-comment change keeps the type docs and gets the doc-comment class"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "doc-comment class"
  - "docs = Markdown only"
  - "Leave it"
recommended: "doc-comment class"
answer: "doc-comment class"
---

# A doc-comment change keeps the type docs and gets the doc-comment class

## Question

306 of 1,400 `docs` commits changed doc comments inside `.ts` files, which the checks treat as code (doc-block examples are type-checked). How is that recorded? ([research 04](../research/04-change-class-census.md#needs-benjamin))

## Answer

Benjamin chose "doc-comment class"; the agent recommended the same (dialog, 2026-12-05).

The type stays `docs` (the why); a `doc-comment` class tells the check selector the commit touched code.

## Rationale

The options and the counts behind them are in [research 04](../research/04-change-class-census.md#needs-benjamin).

## Reversing it

A new answered decision that supersedes this one, before a goal builds on it.
