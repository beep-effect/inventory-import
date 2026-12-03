---
type: Decision
title: "the identity law lands first and covers a package from the pull request that converts it"
date: 2026-12-03
state: answered
---

Raised by research [05](../research/05-enforcement-machinery.md): about 830 places are not on the composer, and
"one more ledger" was turned down the same morning. He was asked by dialog, with the recommended option first, and
chose it.

- Question: how does the law reach `bun run check` while those places still need converting?
- Answer: "Package by package (Recommended)". The law lands first, complete, and reads only the packages already
  converted: a list of covered packages in the law that only grows. Each sweep pull request converts one package
  with `identity:fix` and adds it to the list. The goal is done when the list is deleted and the law reads every
  owned workspace.
- Rationale: a converted package cannot regress while the others are swept, and the list names packages, never
  findings, so it is no ledger of violations. Rejected: "The law last" (other sessions can add unnamed schemas to a
  swept package until the end) and "One pull request" (about 3,000 changed call sites in one branch against a `main`
  that moves many times a day).
- Reverse: delete the list early and fix what the law then finds in one pull request.

Superseded in part, the same day:
[the law covers a package by its identity.ts](2026-12-03-the-law-covers-a-package-by-its-identity-ts.md) replaces the
list of covered packages. Package by package, the law first, and the goal's end stand.
