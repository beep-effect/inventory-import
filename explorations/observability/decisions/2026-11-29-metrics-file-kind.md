---
type: Decision
title: "Metrics are declared in a new .metrics.ts kind"
date: 2026-11-29
state: answered
reversal: "Remove the kind and declare each instrument beside its user."
---

Question: where metric instruments are declared. The copied skill points at `*.instruments.ts`, a kind
`Kinds.schema.ts` lacks, so the block-files law would refuse it.

Answer: a new kind, `.metrics.ts`: a file that declares instruments once, with labels from the allowed subset, and
nothing else. Code records through `Effect.track*` or the declared instrument. The skill's "In this repository"
section names the kind against its example. "I chose; the agent recommended the same."

Rationale: a law can then see every metric the app has. Rejected: instruments inside the service that records them,
and beep-effect's `.instruments.ts` name.
