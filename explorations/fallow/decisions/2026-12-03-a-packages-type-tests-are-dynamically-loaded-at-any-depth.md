---
type: Decision
title: "a package's type tests, test/**/*.types.ts, are dynamically loaded for fallow at any depth of packages/"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Rename, widen the glob"
  - "Make them run under vitest"
  - "Name the two files in fallow"
recommended: "Rename, widen the glob"
answer: "Rename, widen the glob"
---

Raised by step 1 of [goals/identity](../../../goals/identity/SPEC.md). Its two type tests are read by the type-check
and imported by nothing, and fallow's audit refused both as unused files. The repository's form for such a file is
`test/**/*.types.ts`, which `.fallowrc.jsonc` lists under `dynamicallyLoaded`, but the entry's glob,
`packages/*/test/**/*.types.ts`, reached only a package one folder deep, as the kernel and the client are. The two
files are in packages two and three folders deep. He was asked by dialog, with the recommended option first, and
chose it.

- Question: how do the two type tests become reachable for fallow?
- Answer: "Rename, widen the glob (Recommended)". Both take the kernel's form, `*.types.ts`, and the one entry
  becomes `packages/**/test/**/*.types.ts`, so it holds for a package at any depth.
- Rationale: one rule for every package's type tests, in the layout the repository has now; the next package's type
  tests need no entry. Rejected: "Make them run under vitest" (vitest would execute the lines the types refuse, a bad
  name and `annotate` on a class among them) and "Name the two files in fallow" (the list grows by two, and again
  with each package).
- Reverse: put the glob back to one level, and name each deeper type test in the list.
- Lands with: step 1 of [goals/identity](../../../goals/identity/PLAN.md).
