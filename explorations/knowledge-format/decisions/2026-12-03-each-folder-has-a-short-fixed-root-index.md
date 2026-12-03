---
type: Decision
title: "goals/, explorations/ and decisions/ each get a short fixed root index.md"
date: 2026-12-03
state: answered
reversal: "Delete the three files and print the note again, or have a command write each from the folder's packets."
---

Question: step 3 of [`documents-graph`](../../../goals/documents-graph/SPEC.md) holds `docs/`, `goals/`, `explorations/` and the root `decisions/` to OKF 0.3. The format says each bundle should have a root `index.md` declaring `okf_version`; only `docs/` had one, so the check printed a note for the other three and refused nothing. What do the three folders get?

Answer: a short fixed `index.md` each, written once: `okf_version: "0.3"`, a heading, and a link to the folder's README (`decisions/` has no README, so its index says what the folder holds). None lists the packets. The note goes away, and the check then refuses one of the four folders without a root `index.md` that declares the version. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: each folder becomes a declared bundle for three small files, and no pull request that adds a goal or an exploration ever touches them. Rejected: keeping the note, which prints on every run for a thing nobody will do; and an index a command writes from the packets, which every packet's pull request would have to regenerate and would meet every other one on, the reason [the map stopped listing packets](../../ideal-architecture/decisions/2026-12-03-the-map-names-no-goal-or-exploration-and-links-their-indexes.md).

Lands with: [`documents-graph`](../../../goals/documents-graph/SPEC.md), step 4.
