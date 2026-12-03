---
type: Decision
title: "an example is a titled fence under Example (Title), run as a test; the @example tag is refused"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/UnrunExamples.check.ts
---

Raised by research [02](../research/02-effect-jsdoc-conventions.md), [04](../research/04-this-repository-census.md)
and [07](../research/07-the-loop-and-the-laws.md): Effect forbids `@example` and runs each `ts` fence with
`@effect/doctest`; here there are 716 `@example` tags, 588 of them one line, and 82 fences, and nothing compiles
or runs them. He was asked by dialog, with the recommended option first, and chose it.

- Question: what is an example here?
- Answer: "Titled fences, run as tests (Recommended)". **Example (Title)** with a `ts` fence only; the checker
  refuses `@example`. Every fence is type-checked and run in the test tier, with `// =>` lines as assertions. The
  716 tags are rewritten in the migration, and a one-liner that teaches nothing is deleted, not converted.
- Rationale: an example that runs cannot go stale without a failing check. Rejected: "Titled fences, type-checked
  only" (a wrong result stays unnoticed); "Keep @example beside fences" (two layouts, and the one-liners stay).
- Changes: `docs/standards/engineering.md`, which asks for `@example` on pure helpers.
- Reverse: allow `@example` in the checker and drop the run.
