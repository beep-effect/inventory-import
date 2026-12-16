---
type: Decision
title: "The experiment's rows live in one store that only the write service changes"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "One store, written only by the write service"
  - "A scratch Alchemy command on an aggregate"
  - "A browser store filled once from the query"
recommended: "One store, written only by the write service"
answer: "One store, written only by the write service"
---

Question: the experiment's rows come from the sample file through a scratch Alchemy query, held in memory. Once
cells can be saved, the rows must live somewhere that a save changes and the query reads
([report 11](../research/11-editing-in-a-cell.md)). Where?

Answer: one store, written only by the write service. The store the scratch query already reads becomes one
observable reference. The new write service is its only writer and keeps a version for each row, and it can be told
to answer "changed meanwhile" so that the conflict can be seen on screen. "I chose; the agent recommended the same."

Rationale: the decided query stays the one read path, nothing is superseded and there is one copy of the rows.
Rejected: a scratch Alchemy command on an aggregate with a projection (it teaches how a write goes, but adds three
blocks the Items goal writes for real anyway); a browser store filled once from the query (simplest, and it
replaces part of the decision that the table reads through the scratch query).

Reverse: a new decision that writes through a command; the write service's contract stays and only what stands
behind it changes.
