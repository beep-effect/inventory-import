---
type: Decision
title: "Exempt brief-complete held explorations from the two-packet cap and open explorations/versioning"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Exempt brief-complete/held explorations from the 2-packet cap and open explorations/versioning now"
  - "Keep the strict 2-packet cap and hold explorations/versioning"
  - "Open a different exploration packet instead of versioning"
recommended: "Exempt brief-complete/held explorations from the 2-packet cap and open explorations/versioning now"
answer: "Exempt brief-complete/held explorations from the 2-packet cap and open explorations/versioning now"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out#the two-packet active exploration cap"
---

# Exempt brief-complete held explorations from the two-packet cap and open explorations/versioning

## Question

Under [the December 8 cap decision](./2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md), at most two exploration packets may be active at once. Currently both active slots are occupied by [architectural-boundaries](../../architectural-boundaries/README.md) (actively researching) and [federated-knowledge](../../federated-knowledge/README.md) (whose brief is complete with zero open design questions, held only for Benjamin's review). That blocks opening [explorations/versioning](../../versioning/README.md), which Benjamin already chose as the third packet on [December 8](./2026-12-08-the-third-packet-is-versioning.md) (versioning of CLIs, MCP servers, schemas, and APIs). Should brief-complete held explorations be exempt from the two-packet cap so `explorations/versioning` opens now?

## Answer

Exempt brief-complete/held explorations from the 2-packet cap and open explorations/versioning now. Benjamin chose; the agent recommended the same. The two-packet limit now caps actively researching or shaping packets (`architectural-boundaries` and `versioning`), so brief-complete explorations held only for Benjamin's reading (`federated-knowledge`) do not block opening `explorations/versioning`. The 26-goal active cap (`goals go one in, one out`) remains unchanged.

## Rationale

`federated-knowledge` is consuming no research or shaping bandwidth while waiting for Benjamin's brief read; exempting brief-complete held packets preserves the bounded-parallelism intent of December 8 without stalling the queued `versioning` exploration.

- **Rejected — Keep strict 2-packet cap:** Idles exploration capacity on documents that need zero research work.
- **Rejected — Open a different exploration packet:** Overrides December 8's explicit selection of `versioning` as third.

## How to reverse

Record a new decision reinstating a strict total `status: active` count of 2 or closing `explorations/versioning`.
