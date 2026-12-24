---
type: Decision
title: "The promises law asks tsrs for the types"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "tsrs, on one runner"
  - "TypeScript 7.0.2, on two runners"
recommended: "tsrs, on one runner"
answer: "tsrs, on one runner"
decides: goals/five-minute-jobs
---

# The promises law asks tsrs for the types

## Question

The law on promises asks TypeScript 7.0.2 for the types and takes about 300 seconds on a hosted runner. Which compiler
should it ask?

## Answer

Benjamin chose "tsrs, on one runner"; the agent recommended the same, on the condition that every planted violation is
first shown to be refused on tsrs.

tsrs already type-checks every package. In a trial over the whole repository it gave the same 2,560 places and the
same 44 findings for about 60% of the processor time. The predicted job is about 190 seconds.

## Options

- **tsrs, on one runner.** One compiler for the packages' checks and for this law.
- **TypeScript 7.0.2, on two runners.** Each job is predicted at about 170 seconds, for one more runner on every run.

## Reversing it

The law opens its compiler in one place. Give it TypeScript's again and split the law by folder.
