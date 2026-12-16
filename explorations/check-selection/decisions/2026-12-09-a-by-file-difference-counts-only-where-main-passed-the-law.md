---
type: Decision
title: "A by-file difference counts against a law only where main passed that law"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-selection#3
options:
  - "Only where main passed"
  - "Every difference counts"
recommended: "Only where main passed"
answer: "Only where main passed"
---

# A by-file difference counts against a law only where main passed that law

## Question

The both-ways comparison of step 3 ran seven ledger laws whole and by file over 20 merges. Where `main` passed a law
before the merge, the two runs never differed. They differed 7 times for `literal-aliases`, `readonly` and
`test-asserts` and twice for `option-identity` and `test-bodies`, each time on a merge whose `main` already failed
that law on files the merge did not touch: the whole run failed and the by-file run passed. Does such a difference
count against a law?

## Answer

Benjamin chose "Only where main passed"; the agent recommended the same (dialog, 2026-12-09).

A differing verdict counts against a law only when `main` passed that law at the merge's parent. A change is not
blamed for what `main` already failed. A red `main` is found by the whole run: the nightly forced run of step 1,
and until it exists a whole run asked for by name.
