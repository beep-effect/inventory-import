---
type: Decision
title: "The ported nlp-processing and wink use this repository's @beep/observability; beep-effect's observability, colors and runtime-env stay out"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Rewrite onto ours"
  - "Port theirs under a new name"
recommended: "Rewrite onto ours"
answer: "Rewrite onto ours"
decides: goals/knowledge-substrate-ports
---

# Ported NLP code uses this repository's observability

## Question

This repository already has a package named `@beep/observability`, with its own content. In beep-effect, a
different `@beep/observability` is imported by only two of the packages this goal ports:

- nlp-processing: `observeWorkflow`, `summarizeCause`, `redactCauseSummary` and `trackDuration` from the root, plus
  `CauseClassification` and the metric `catalog`.
- wink: `observeWorkflow` and `summarizeCause`.

beep-effect's `colors` and `runtime-env` enter the closure only through that package.

## Answer

"Rewrite onto ours". The call sites are re-pointed at this repository's `@beep/observability` or at plain Effect
spans and metrics. A helper it lacks is added to it, schema first, in this goal. beep-effect's observability,
colors and runtime-env are not ported.

- Rejected: "Port theirs under a new name", which would add about 12,000 lines and a second observability package to
  keep in step with the first.
- Lands with: [goals/knowledge-substrate-ports](../../../goals/knowledge-substrate-ports/SPEC.md).
