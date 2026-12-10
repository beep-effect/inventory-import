---
type: Decision
title: "The primitives are built in the first goal, after the brief"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "First goal, after the brief"
  - "Draft PR during research"
  - "Scratchpad experiment"
recommended: "First goal, after the brief"
answer: "First goal, after the brief"
---

# The primitives are built in the first goal, after the brief

I chose; the agent recommended the same.

## Question

I asked for the core schemas, events, commands, queries and other `@alchemy.run` primitives to be built beforehand, test first. No local checks run on any machine now, and CI runs nothing in `scratchpad/`. Where is that code first written?

## Answer

In the first goal, after the brief. The exploration ends in documents; goal one generates `packages/knowledge/domain` and writes the schemas, then the events, commands and queries, each test first, proven by hosted CI.

## Rationale

A draft pull request during the research gives earlier code and rework wherever the research or my answers change the model. A scratchpad experiment, as the identity and data-table packets did, needs the no-local-checks rule lifted, since CI does not run it.

## How to reverse

A new decision that starts a draft pull request or a scratchpad experiment before the brief is signed.
