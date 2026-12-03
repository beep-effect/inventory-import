---
type: Decision
title: "while the sweep runs, the law covers a package once its identity.ts is made with the new composer"
date: 2026-12-03
state: answered
---

Raised by the review of the draft brief and goal: the list of covered packages that
[the law covers a package from its sweep](2026-12-03-the-law-covers-a-package-from-its-sweep.md) asks for is one
array in the law's source, and each of the 27 sweep pull requests would add a line to it, so every sweep conflicts
with the one merged before it. He was asked by dialog, with the recommended option first, and chose it.

- Question: how does the identity law know which packages it already covers?
- Answer: "By identity.ts (Recommended)". A package is covered once its `src/internal/identity.ts` is made with
  the new composer (`Identity.make`). The law reads that file and nothing shared. At the close the rule is deleted
  and the law reads every owned workspace.
- Rationale: no file that two sweeps both edit; a package `create-package` makes is covered from its first commit;
  and the rule goes at the close the same way the list would have. A covered package cannot drop out quietly: the
  law's first rule holds `identity.ts` to the one statement, so the only way out is to write the old composer back,
  which a reviewer sees in the diff of that one file. This amends the earlier decision's "a list of covered
  packages in the law that only grows"; package by package, the law first, and the goal's end stand. Rejected:
  "The list, as decided" (one place shows coverage, at the cost of a rebase of every sweep after every merge).
- Reverse: add the list to the law and have each remaining sweep add its line.
