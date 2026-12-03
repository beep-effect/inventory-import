---
type: Decision
title: "a sweep writes a missing description, and lists apart the ones it had no doc comment for"
date: 2026-12-03
state: answered
---

Raised by the review of the draft goal: of the 91 declarations the autofix leaves with no description, about 34
have no doc comment to take one from, and the draft's rule ("from the declaration's own doc comment") did not cover
them. A description is read in the OpenAPI document and in generated schemas, never on a screen. He was asked by
dialog, with the recommended option first, and chose it.

- Question: who writes the descriptions that have no doc comment behind them?
- Answer: "The sweep, listed apart (Recommended)". Where the declaration has a doc comment, the description is its
  first sentence. Where it has none, the sweep writes one sentence from the declaration's fields and its callers.
  The pull request's body lists both kinds, the second under its own heading, "written with no doc comment", with
  file and line.
- Rationale: no sweep waits on a dialog, and the few sentences nobody wrote before are in one place to read.
  `identity:fix` still writes no description. Rejected: "You, per sweep" (about 16 sweeps stop for a question
  each).
- Reverse: have a sweep hand those declarations up under "Needs Benjamin" and leave them unnamed until answered.
