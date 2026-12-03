---
type: Decision
title: "a comment carries no provenance; a decision is named in one form, and the law checks the file exists"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Comments.check.ts
---

Raised by research [04](../research/04-this-repository-census.md) and [07](../research/07-the-loop-and-the-laws.md):
about 1,000 comment lines carry a date (652), his name (394), a `goals/` path (300), a step number (236) or a pull
request number (15), and at least 19 of the paths are already wrong; `docs/building.md` asks a comment for "the
decision it records". He was asked by dialog, with the recommended option first, and chose it.

- Question: what may a comment say about where a rule came from?
- Answer: "Ban it; one checked pointer form (Recommended)". A law refuses a date, a person's name, a goal, step or
  pull request number and a repository path in any comment or doc block. A comment that rests on a decision uses one
  form, `decision: <slug>`, and the law checks that the decisions file exists. The why stays in the comment; who
  and when live in the decision and in git.
- Rationale: the pointer cannot go stale, and the reader of a surprising line keeps a route to its decision.
  Rejected: "Ban it, no pointers at all" (no route); "Keep provenance, check the paths" (fixes 19 paths and leaves
  the rest).
- Changes: `docs/building.md`, "Comments and documentation", and the headers of the laws themselves, which name
  their goal and date today.
- Reverse: remove the law; the pointer form may stay as a convention.
