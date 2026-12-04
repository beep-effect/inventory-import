---
type: Decision
title: "The experiment carries the table's core of the port only; Foundry's wire is no longer a constraint"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "The table's core only"
  - "Whole port, as its own package"
  - "Whole port, inside the table experiment"
recommended: "The table's core only"
answer: "The table's core only"
---

Question: how much of the OSDK port does the table experiment carry? The port is 67,756 lines in 31 concepts. Nine
of them (Media, Geo, TimeSeries, Agent, Action, Attachment, CipherText, Security, Subscription) are 26,342 lines a
table never reads, and `Api` and `Client` are Foundry's HTTP routes and transport. Its doc examples import from
`@beep/scratchpad/osdk/...`, and `bun run beep scratch check` fails on it: no `NOTE.md`, an unresolved `@beep/schema`
import ([report 01](../research/01-the-osdk-port.md)).

Answer: the table's core only. The experiment keeps what a table reads: Property, DataType, Value, ValueType,
ValueFormat, Filter, Aggregation, the ordering and page parts of ObjectSet, ObjectType and Identifier. Foundry's
wire names stop being a constraint, so the geo and analyzed-text filter members and the Foundry-only addresses go.
"I chose; the agent recommended the same." He added, unasked, the same day: "feel free to cut & prune anything I
added. Like I said it was an osdk-ts core api port not exactly built with the intention of what I'm trying to
achieve" ([CAPTURE.md](../CAPTURE.md)).

Rationale: the smallest thing that is true, and the scratch check can pass. The full port is not lost: the pruning
is done from a copy whose first state is committed, so it stays in history. Rejected: the whole port as a separate
ontology core the table depends on (keeps the door open to a real Foundry ontology, at the cost of 67,000 lines
brought up to the repository's laws, most of them unused by the table); the whole port left inside the experiment
(no trimming now, and neither the scratch check nor graduation can pass until all of it does).

Reverse: a new decision that restores a concept from history when a table needs it (a map-aware column brings Geo
back), or that makes the whole port a package of its own.
