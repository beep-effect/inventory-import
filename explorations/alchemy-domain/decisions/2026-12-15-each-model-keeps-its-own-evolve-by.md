---
type: Decision
title: "Each model keeps its own evolveBy"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Keep two copies"
  - "Move it to the kernel"
  - "No helper at all"
recommended: "Keep two copies"
answer: "Keep two copies"
---

Asked in #1929 (move 6, the people model in memory).

**Question:** `evolveBy`, the helper an event uses to fold itself into its aggregate's state, is the same sixteen lines
in the catalog's and the access model's package, and the clone law flagged it. Where should it live?

**Answer:** I chose two copies; the agent recommended the same. Each model keeps its own `internal/evolveBy.ts`, and
`.fallowrc.jsonc` names the pair as kept apart, with the reason.

**Why:**
- The prover reads each event's `evolve` through a relative import, and nobody has checked that it reads one from
  another package.
- Rejected, the kernel: one copy, but the kernel would hold a helper of the models' blocks, and catalog's proofs would
  change in a pull request about people.
- Rejected, no helper: every event file of both packages would repeat more lines.
