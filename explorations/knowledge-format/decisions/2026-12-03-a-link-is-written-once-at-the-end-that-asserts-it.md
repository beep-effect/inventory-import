---
type: Decision
title: "A typed link is a frontmatter field written once, at the end that asserts it; the other end is printed"
date: 2026-12-03
state: answered
reversal: "Write a relation at both ends again and have the check refuse a disagreement."
---

Question: where is a typed link between two documents written? Today a goal's `from:` and its exploration's `goals:` say one relation at both ends by hand, and they disagree in eleven places in `explorations/ideal-architecture/README.md` ([report 05](../research/05-a-graph-over-the-real-documents.md)).

Answer: once. A link is a frontmatter field whose schema names its kind and the types it may point at. The other end is printed by a command and never written by hand. A link in the body stays prose: the check holds only that its target exists. The first step prints the disagreements and deletes nothing; no hand-written list goes until Benjamin has ruled on it. "I chose; the agent recommended the same."

Rationale: a relation written twice drifts, and the list at the far end is a file many sessions edit (each new goal edits its packet's README). The schema can declare a field per type and cannot declare a title on a body link. Rejected: both ends hand-written and held equal (keeps a clickable list on GitHub and the shared file); the kind in the body link's title (types the 5,440 links where they stand, undeclared per type, and a rewrite of the prose can drop it).

Still Benjamin's, each its own question ([report 06](../research/06-the-adhd-run.md)): what replaces a packet's `goals:` list and its Goals table for a reader on GitHub, which amends "goals without a brief"; what `from:` means on a file that is not a goal; how a carried goal records its origin; where a decision's being superseded is written.
