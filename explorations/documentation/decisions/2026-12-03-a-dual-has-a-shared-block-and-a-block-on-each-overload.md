---
type: Decision
title: "a dual has one shared block on the export and a short block of its own on each overload"
date: 2026-12-03
state: answered
---

Raised by research [02](../research/02-effect-jsdoc-conventions.md) and
[04](../research/04-this-repository-census.md): Effect writes one block on the export and a codemod copies it onto
each overload at publish; here 1,428 duals hold 2,856 call signatures, none with its own block. He was asked by
dialog, with the recommended option first, and chose it.

- Question: what does each overload of a `dual` carry?
- Answer: "Shared block + own block per overload (Recommended)". The export holds the lead, **When to use**,
  **Details** and **Gotchas** once. Each overload holds a short block written by hand: one line naming its form
  (data-first or data-last) and one example in that form. A law requires both.
- Rationale: nothing is said twice, and hover on a call shows the form being called. Rejected: "Full hand-written
  block per overload" (2,856 full blocks whose two copies can drift); "One block, copied by a generator" (the
  overloads are not documented separately in the source).
- Reverse: drop the law's overload clause and project the export's block onto each signature with a command.
