---
type: Decision
title: "Trial 1's replay ends; the Bombadil spec stays, run on demand"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Drop the replay, keep Bombadil on demand"
  - "Drop both"
  - "Keep both"
recommended: "Drop the replay, keep Bombadil on demand"
answer: "Drop the replay, keep Bombadil on demand"
---

# Trial 1's replay ends; the Bombadil spec stays, run on demand

I chose; the agent recommended the same.

## Question

Two of the trials left experiments in the scratchpad. `protocol-replay` holds trial 1's Quint model and its 80
replayed traces; the two waits it caught are now guarded by plain tests in the domain package.
`bombadil-import-screens` holds trial 2's spec, and the `*.bombadil.ts` exemption from the source laws exists for it
alone. What happens to them?

## Answer

`protocol-replay` ends with `bun run beep scratch drop`, its learned line naming report 02 and the two tests, and
git keeps its files. `bombadil-import-screens` stays as an experiment run by hand, with its exemption, until a screen
is complex enough to justify it; its report names `goals/workflow-table` as the likely one.

## Rationale

The replay's finding is written down and guarded by two tests that run in CI; its model is checked only by hand on a
JVM, so keeping it keeps 37,000 lines of traces that nothing reads. The Bombadil spec caught a planted break and is
the one ready way to explore a screen's states; dropping it would mean writing it and its exemption again when
richer screens arrive.

## How to reverse

Restore `protocol-replay` from git with a new experiment, or drop `bombadil-import-screens` and remove its exemption
as the decision "Bombadil specs are exempt from Effect source laws by file pattern" says.
