---
type: Decision
title: "a test that names something uses its package's $I, and the fix converts tests as it converts src"
date: 2026-12-03
state: answered
---

Raised by the review of the draft brief and goal: 33 test files import their package's old composer
(`$AccessHostId` and the like) from `src/internal/identity.ts`, on 136 lines in 46 files with the calls counted,
and that export is gone once a package is swept. The draft's sweeps converted `src` only, so each would have
broken its own package's tests. He was asked by dialog, with the recommended option first, and chose it.

- Question: what do those tests use once the old composer is gone?
- Answer: "The package's $I (Recommended)". `identity:fix` has a mode for tests that rewrites the old composer's
  calls in `test/` exactly as in `src`, importing `$I` from the package's own `src/internal/identity.ts`. Each
  sweep type-checks and runs its package's tests.
- Rationale: mechanical, and the repository keeps one way to name a thing.
  [The law reads src only](2026-12-03-the-law-reads-src-only.md) stands: the law does not read a test, require a
  name there, or count a test's names in its once-per-package pass. A test that writes a literal key keeps it,
  under the language service's path formula. That decision's rationale said a fixture cannot collide with the code
  it tests; a fixture named through `$I` can, and Effect then resolves two schemas to one identifier inside that
  test only, which the test's author sees. Rejected: "Literals again" (about 136 lines rewritten by hand) and
  "$I, and the law reads its use" (about 250 more places read on every check, for a rule that requires nothing).
- Reverse: give the fix's tests mode a second form that writes literal keys and plain `.annotate({ description })`.
