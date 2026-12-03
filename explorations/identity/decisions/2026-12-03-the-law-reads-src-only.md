---
type: Decision
title: "the identity law reads src, never a test"
date: 2026-12-03
state: answered
---

Raised by research [03](../research/03-alchemy-domain-naming.md) and [05](../research/05-enforcement-machinery.md):
tests declare their own fixtures, 31 service keys written as literals and 113 model blocks, 103 of them with no
annotation. He was asked by dialog, with the recommended option first, and chose it.

- Question: does the identity law read test files?
- Answer: "`src` only (Recommended)". A test names its fixtures as it likes.
- Rationale: a literal service key in a test stays under the language service's path formula
  (`<package>/<path>/<file>/<Class>`), which can never equal a `<package>/<Name>` identifier in `src`, so a fixture
  cannot collide with the code it tests. Rejected: "Tests too" (about 250 more places, and fixtures such as
  `Elsewhere` and `Counter` renamed because they repeat across test files).
- Reverse: add `test` to what the law reads and to its once-per-package pass.
