---
type: Decision
title: "A push of documents alone starts no Fallow run"
date: 2026-12-29
state: answered
chose: orchestrator
asked: delegated
decides: goals/check-relevance
options:
  - "Skip both jobs when documents alone changed"
  - "Run both on every push"
recommended: "Skip both jobs when documents alone changed"
answer: "Skip both jobs when documents alone changed"
---

# A push of documents alone starts no Fallow run

## Question

Each push to `main` starts two jobs of `fallow.yml`: one writes the health badge, the other saves the vectors the night's scan for
similar functions starts from. Both read code. Should a push that changed documents alone start them?

## Answer

The orchestrating session chose "Skip both jobs when documents alone changed", under Benjamin's rule that a missed target is fixed.

- Decision 7 of the frozen [log](../DECISIONS.md) says a job writes the badge on each push to `main`. A push of documents alone is now the
  exception: the badge it would write is the one already there.
- The night still starts from the newest saved vectors: it restores them by the start of their name, whichever push saved them.
- A push of several commits is judged by all of them together. One code file in any of them starts the run.
- What counts as a document is the documents table (`documents` in `CheckProfile.schema.ts`), as everywhere else in CI.

## How to reverse it

Remove `paths-ignore` from `.github/workflows/fallow.yml`, and the test that holds it to the documents table.
