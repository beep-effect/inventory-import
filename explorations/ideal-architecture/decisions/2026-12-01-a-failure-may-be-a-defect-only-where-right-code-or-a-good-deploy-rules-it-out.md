---
type: Decision
title: "A failure may be a defect only where right code or a good deploy rules it out"
date: 2026-12-01
state: answered
---

Step 6 of [reference-grade](../../../goals/reference-grade/PLAN.md) read the 206 places, in code that is not a test,
that turn a failure into a defect ([the census](../../../goals/reference-grade/defects-census.md), `main` e11164a9):
storage 73 (70 a person sees as a 500), invariant 29, encode 29, external 19, config 15, a stored row that no longer
decodes 12, a decode of our own value 12, a declared refusal 6, outside input 6, `never` 3, timeout 2. Benjamin
delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator chose the recommendation. Benjamin
can supersede it.

- Question: which kinds of failure may stay a defect?
- Answer: "Invariant, own codec, config (Recommended)". A defect only where right code or a good deploy rules the
  failure out: a broken invariant (29), encoding or decoding a value our own code made (41), a setting at start (15).
  The other 118 places (98 a person sees: storage, outside systems, stored rows that no longer decode, outside input,
  declared refusals, timeouts) become typed failures the screen words through `sayError`; the 3 `never` are removed.
  The orchestrator's reason: "the person's experience comes first. A storage or outside-system failure a person meets
  gets words through sayError, never a bare 500. Do the rewrite one package per PR, and see the worded failure on
  screen where a person meets it."
- Rejected: storage may stay a defect (45 places rewritten, but a person keeps meeting an unworded failure when D1
  fails); only a broken invariant (174 places rewritten, much of it ceremony around encodes that cannot fail).
- Where: `docs/standards/errors.md`, "A defect is a broken invariant"; the law in
  [the decision on its form](2026-12-01-a-defect-is-named-at-its-place.md).
- Reverse: a new decision naming the further kinds that may be a defect.
